// Everyday Malayalam vocabulary used across all three diagnostic rounds.
// `syllables` is a rough spoken-syllable count used for Round 3 analysis.
export const ITEMS = [
  { id: 'apple', ml: 'ആപ്പിൾ', en: 'Apple', syllables: 3, color: '#E4572E' },
  { id: 'mango', ml: 'മാമ്പഴം', en: 'Mango', syllables: 3, color: '#F5A623' },
  { id: 'banana', ml: 'പഴം', en: 'Banana', syllables: 2, color: '#F2C94C' },
  { id: 'ball', ml: 'പന്ത്', en: 'Ball', syllables: 1, color: '#3D7DE0' },
  { id: 'cat', ml: 'പൂച്ച', en: 'Cat', syllables: 2, color: '#8E6CC9' },
  { id: 'dog', ml: 'നായ', en: 'Dog', syllables: 1, color: '#C98A5B' },
  { id: 'car', ml: 'കാർ', en: 'Car', syllables: 1, color: '#2F9E8F' },
  { id: 'water', ml: 'വെള്ളം', en: 'Water', syllables: 2, color: '#4AA8D8' },
  { id: 'elephant', ml: 'ആന', en: 'Elephant', syllables: 2, color: '#7C8FA8' },
  { id: 'tree', ml: 'മരം', en: 'Tree', syllables: 2, color: '#3FA34D' },
];

export const ITEMS_BY_ID = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

export function getItem(id) {
  return ITEMS_BY_ID[id] || ITEMS[0];
}
