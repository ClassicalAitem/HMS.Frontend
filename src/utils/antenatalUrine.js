export const parseAntenatalUrine = (value = '') => {
  const results = {
    urineProtein: '',
    urineSugar: '',
    urineOther: '',
  };
  const otherResults = [];

  String(value || '')
    .split(/[;|]/)
    .map((result) => result.trim())
    .filter(Boolean)
    .forEach((result) => {
      const match = result.match(/^(Protein|Sugar)\s*-\s*(.*)$/i);
      if (!match) {
        otherResults.push(result);
        return;
      }

      const field = match[1].toLowerCase() === 'protein' ? 'urineProtein' : 'urineSugar';
      results[field] = match[2].trim();
    });

  results.urineOther = otherResults.join('; ');
  return results;
};

export const formatAntenatalUrine = ({
  urineProtein = '',
  urineSugar = '',
  urineOther = '',
} = {}) => {
  const protein = String(urineProtein || '').trim();
  const sugar = String(urineSugar || '').trim();
  const other = String(urineOther || '').trim();

  return [
    other,
    protein && `Protein - ${protein}`,
    sugar && `Sugar - ${sugar}`,
  ]
    .filter(Boolean)
    .join('; ');
};
