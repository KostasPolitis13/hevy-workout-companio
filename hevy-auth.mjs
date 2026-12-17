import { randomBytes } from 'node:crypto';
import { analyticsWorkouts, exerciseCatalog, fetchHevyCollection } from './hevy-data.mjs';

const sessionLifetime = 8 * 60 * 60 * 1000;
const pendingLifetime = 10 * 60 * 1000;
const verificationInterval = 60 * 1000;
const randomId = () => randomBytes(32).toString('base64url');
const authorizationLost = () => Object.assign(new Error('Hevy authorization unavailable'),{authorizationLost:true});
const providerError = (status) => Object.assign(new Error('Hevy request failed'),{status});
const requestOptions = () => ({signal:AbortSignal.timeout(10000),redirect:'error'});

export function appConfig(env) {
  const port = Number(env.PORT ?? 4178);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer from 1 to 65535');
  let url;
  try {
    url = new URL(env.APP_ORIGIN ?? `http://127.0.0.1:${port}`);
  } catch {
    throw new Error('APP_ORIGIN must be a valid origin URL');
  }
  const secure = url.protocol === 'https:';
  const loopback = url.hostname === '127.0.0.1' && url.origin === `http://127.0.0.1:${port}`;
  if ((!secure && !loopback) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('APP_ORIGIN must be an HTTPS origin or the configured HTTP loopback origin');
  }
  const clientId = env.HEVY_CLIENT_ID?.trim();
  const clientSecret = env.HEVY_CLIENT_SECRET?.trim();
  if (Boolean(clientId) !== Boolean(clientSecret) || (secure && !clientId)) {
    throw new Error('Configure both Hevy OAuth credentials');
  }
  return {port,host:secure?'0.0.0.0':'127.0.0.1',origin:url.origin,authority:url.host,secure,clientId,clientSecret};
}

export function hevySessions(config, {request = fetch, now = Date.now} = {}) {
  const sessions = new Map();
  const name = config.secure ? '__Host-hevy_session' : 'hevy_session';
  const callback = config.origin+'/oauth/callback';
  const cookie = (id, age) => `${name}=${id}; Path=/; HttpOnly; SameSite=Lax${config.secure?'; Secure':''}; Max-Age=${age}`;
  const remove = (session) => {
    if (!session) return;
    sessions.delete(session.id);
    session.tokens = session.history = session.catalog = undefined;
  };
  const current = (session) => session && sessions.get(session.id) === session && session.expiresAt > now();
  const requireCurrent = (session) => {
    if (current(session)) return;
    remove(session);
    throw authorizationLost();
  };
  const sweep = () => {
    for (const session of sessions.values()) if (!current(session)) remove(session);
  };

  async function exchange(fields) {
    const response = await request('https://hevy.com/api/token',{
      ...requestOptions(),method:'POST',
      body:new URLSearchParams({...fields,client_id:config.clientId,client_secret:config.clientSecret}),
    });
    if (!response.ok) {
      if (fields.grant_type === 'refresh_token' && [400,401,403].includes(response.status)) {
        const error = await response.json().catch(()=>null);
        if (error?.error === 'invalid_grant') throw authorizationLost();
      }
      throw providerError(response.status);
    }
    const data = await response.json();
    if (typeof data?.access_token !== 'string' || !data.access_token ||
        typeof data.refresh_token !== 'string' || !data.refresh_token ||
        !Number.isFinite(data.expires_in) || data.expires_in <= 0 ||
        !Number.isFinite(now()+data.expires_in*1000)) throw new Error('Incomplete Hevy token response');
    return {access:data.access_token,refresh:data.refresh_token,expiresAt:now()+data.expires_in*1000,
      username:typeof data.username==='string'?data.username:undefined};
  }

  async function accessToken(session) {
    requireCurrent(session);
    if (session.tokens.expiresAt > now()+30000) return session.tokens.access;
    session.refreshing ??= exchange({grant_type:'refresh_token',refresh_token:session.tokens.refresh}).then((tokens)=>{
      requireCurrent(session);
      session.tokens = {...tokens,username:session.tokens.username};
      return tokens.access;
    }).finally(()=>{delete session.refreshing;});
    return session.refreshing;
  }

  async function verify(session) {
    requireCurrent(session);
    if (session.verifiedUntil > now() && session.tokens.expiresAt > now()) return;
    session.verifying ??= (async()=>{
      const access = await accessToken(session);
      const response = await request('https://api.hevyapp.com/v1/workouts/count',{
        ...requestOptions(),headers:{Authorization:`Bearer ${access}`},
      });
      if ([401,403].includes(response.status)) throw authorizationLost();
      if (!response.ok) throw providerError(response.status);
      const data = await response.json();
      if (!Number.isSafeInteger(data?.workout_count) || data.workout_count < 0) throw new Error('Invalid Hevy workout count');
      requireCurrent(session);
      session.verifiedUntil = now()+verificationInterval;
    })().finally(()=>{delete session.verifying;});
    return session.verifying;
  }

  async function sync(session) {
    requireCurrent(session);
    session.syncing ??= (async()=>{
      const token = () => accessToken(session);
      const history = await fetchHevyCollection('workouts','workouts',token,{request});
      const verifiedUntil = now()+verificationInterval;
      let templates;
      try {
        templates = await fetchHevyCollection('exercise_templates','exercise_templates',token,{optional:true,request});
      } catch (error) {
        if (error.authorizationLost) throw error;
      }
      requireCurrent(session);
      session.history = analyticsWorkouts(history);
      if (templates) session.catalog = exerciseCatalog(templates);
      session.metadataUnavailable = !templates?.length;
      session.verifiedUntil = verifiedUntil;
    })().finally(()=>{delete session.syncing;});
    return session.syncing;
  }

  return {
    cookie, current, remove, sweep, sync, verify,
    lookup(header = '') {
      const id = header.split(';').map((part)=>part.trim()).find((part)=>part.startsWith(name+'='))?.slice(name.length+1);
      const session = sessions.get(id);
      if (current(session)) return session;
      remove(session);
    },
    begin(previous) {
      sweep();
      remove(previous);
      const session = {id:randomId(),state:randomId(),expiresAt:now()+pendingLifetime};
      sessions.set(session.id,session);
      const params = new URLSearchParams({client_id:config.clientId,redirect_uri:callback,state:session.state});
      return {location:`https://hevy.com/oauth/authorize?${params}`,cookie:cookie(session.id,pendingLifetime/1000)};
    },
    async complete(session, params) {
      if (!current(session) || !session.state || params.get('state') !== session.state) return {invalid:true};
      delete session.state;
      const code = params.get('code');
      if (!code || params.has('error')) {
        remove(session);
        return {cookie:cookie('',0),location:'/?connection=cancelled'};
      }
      try {
        const tokens = await exchange({grant_type:'authorization_code',code});
        requireCurrent(session);
        remove(session);
        const authenticated = {id:randomId(),tokens,expiresAt:now()+sessionLifetime};
        sessions.set(authenticated.id,authenticated);
        return {cookie:cookie(authenticated.id,sessionLifetime/1000),location:'/'};
      } catch (error) {
        remove(session);
        throw error;
      }
    },
  };
}
