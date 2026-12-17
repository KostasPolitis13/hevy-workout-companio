// Training volume is displayed in whole kilograms. Calculations keep full precision.
const wholeKg = new Intl.NumberFormat('en-GB',{maximumFractionDigits:0});
const signedKg = new Intl.NumberFormat('en-GB',{maximumFractionDigits:0,signDisplay:'exceptZero'});

export function formatVolume(kg, unit = ' kg', missing = '—') {
  return Number.isFinite(kg) ? wholeKg.format(kg)+unit : missing;
}

export function formatSignedVolume(kg, unit = ' kg', missing = '—') {
  return Number.isFinite(kg) ? signedKg.format(kg)+unit : missing;
}
