// Original schematic artwork for this project. Each half is drawn independently of any external asset.
const outline = 'M0 37Q8 37 10 32L11 37Q21 39 29 42Q37 43 40 56L47 82 56 113Q56 119 51 119L44 113 31 84 27 66Q25 84 20 95Q25 107 23 126L18 151Q20 161 17 174L13 191 20 197Q20 201 15 202L1 202 3 192 4 175 4 157 6 148 2 120 0 111';
const shared = [
  ['shoulders','M20 42Q31 39 36 49L39 59Q31 63 25 57Z'],
  ['forearms','M34 79Q41 76 45 82L52 108 47 112Q42 105 34 79Z'],
  ['calves','M7 155Q13 149 17 155Q19 170 12 188L6 190Q9 173 7 155Z'],
];
const front = [
  ['chest','M2 42Q13 39 20 44L25 56Q20 65 4 61L2 57Z'],
  ['abdominals','M2 65Q9 66 15 63L17 78Q16 90 9 99L2 95Z'],
  ['biceps','M28 61Q33 65 39 61L44 77Q40 82 34 78Z'],
  ['quadriceps','M8 104Q15 101 21 98Q25 122 17 148L12 150Q13 137 8 104Z'],
  ['adductors','M3 107L8 108Q12 130 11 147L7 144Z'],
];
const back = [
  ['traps','M2 38Q8 35 12 40L20 43 13 54 3 63Z'],
  ['upper_back','M14 54L21 45 25 58 22 67 11 69 5 64Z'],
  ['lats','M6 69Q16 75 24 65Q23 82 15 93L9 87Z'],
  ['lower_back','M2 68L8 75 13 94Q8 100 2 100Z'],
  ['triceps','M27 60Q35 65 39 61L44 76Q39 81 33 77Z'],
  ['glutes','M2 102Q10 100 19 96Q24 103 23 112Q19 123 4 118Z'],
  ['hamstrings','M5 122Q15 127 22 117L18 143 13 151 7 146Z'],
];
const makeHalf = (specific) => '<path d="'+outline+'"/>'+[...shared,...specific]
  .map(([key,path])=>'<path d="'+path+'" fill="{{'+key+'}}"/>').join('');
const figure = (x,label,regions) => {
  const half = makeHalf(regions);
  return `<g transform="translate(${x} 3) scale(.93)" stroke="#56708f" stroke-width="1" stroke-linejoin="round" fill="#22314a">
  <ellipse cx="0" cy="21" rx="13" ry="16"/>
  <path d="M-9 33Q0 39 9 33L10 42 0 51-10 42Z"/>
  ${half}<g transform="scale(-1 1)">${half}</g>
  <text x="0" y="221" text-anchor="middle" fill="#bacbe0" stroke="none">${label}</text></g>`;
};
const legend = [['#293850','0%'],['#355C85','Below 5%'],['#3E79A9','5–9.9%'],['#419DB6','10–14.9%'],['#55D4C1','15% or more'],['#172238','Unavailable']];
export default `<svg xmlns="http://www.w3.org/2000/svg" width="425" height="218" viewBox="0 0 425 218" font-family="system-ui,sans-serif" font-size="11">
<title>Primary muscle share of working sets</title><rect width="425" height="218" rx="13" fill="#0e1a2c"/>
${figure(65,'FRONT',front)}${figure(187,'BACK',back)}
<path d="M254 20V199" stroke="#304058"/><text x="273" y="35" fill="#e1ebfa">Share of all working sets</text>
${legend.map(([color,label],i)=>`<rect x="273" y="${50+23*i}" width="12" height="12" rx="2" fill="${color}" stroke="#3b506c"/><text x="295" y="${60+23*i}" fill="#b9c9de">${label}</text>`).join('')}
<text x="273" y="202" fill="#a6bad4">Primary muscles only</text></svg>`;
