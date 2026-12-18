/** Editorial browsing order. IDs refer to existing rows; no catalog records are rewritten. */
const common: readonly [string, string, string?][] = [
  ['catalog:0025', 'Barbell Bench Press'], ['catalog:0198', 'Lat Pulldown', 'lat pull down'],
  ['catalog:0043', 'Barbell Back Squat'], ['catalog:0405', 'Seated Dumbbell Shoulder Press'],
  ['catalog:9001', 'Standing Barbell Overhead Press', 'barbell overhead press standing military press'],
  ['catalog:0416', 'Dumbbell Curl', 'standing dumbbell biceps curl'], ['catalog:0585', 'Leg Extension'],
  ['catalog:0314', 'Incline Dumbbell Press', 'incline dumbbell bench press'], ['catalog:0861', 'Seated Cable Row'],
  ['catalog:0327', 'Chest-Supported Dumbbell Row', 'dumbbell incline row chest supported row'],
  ['catalog:0085', 'Barbell Romanian Deadlift'], ['catalog:9007', 'Barbell Hip Thrust', 'hip thrust'],
  ['catalog:0334', 'Dumbbell Lateral Raise'], ['catalog:9002', 'Cable Face Pull', 'facepull rope face pull'],
  ['catalog:0200', 'Rope Triceps Pushdown', 'tricep pushdown triceps pushdown'],
  ['catalog:0201', 'Straight-Bar Triceps Pushdown', 'straight bar cable pushdown tricep push down'],
  ['catalog:0599', 'Seated Leg Curl'],
  ['catalog:0289', 'Dumbbell Bench Press'], ['catalog:0292', 'Single-Arm Dumbbell Row', 'dumbbell row'],
  ['catalog:0605', 'Standing Machine Calf Raise'], ['catalog:0175', 'Cable Crunch', 'kneeling cable crunch'],
  ['catalog:0313', 'Dumbbell Hammer Curl', 'hammer curl'],
  ['catalog:9003', 'EZ-Bar Preacher Curl', 'ez barbell preacher curl ez curl bar preacher curl'],
  ['catalog:0586', 'Lying Leg Curl'], ['catalog:9005', 'Bulgarian Split Squat', 'rear foot elevated split squat rfess'],
  ['catalog:0739', '45° Leg Press', 'leg press sled leg press'],
  ['catalog:0047', 'Incline Barbell Bench Press'], ['catalog:0027', 'Barbell Bent-Over Row'],
  ['catalog:0743', 'Hack Squat'], ['catalog:0603', 'Machine Shoulder Press'],
  ['catalog:0378', 'Bent-Over Dumbbell Reverse Fly', 'dumbbell rear fly bent over rear delt fly'],
  ['catalog:0032', 'Barbell Deadlift'], ['catalog:0274', 'Floor Crunch'],
  ['catalog:9011', 'Side Plank', 'side plank hold lateral plank'],
  ['catalog:0033', 'Decline Barbell Bench Press'], ['catalog:0017', 'Assisted Pull-Up'],
  ['catalog:1760', 'Goblet Squat'], ['catalog:9006', 'Walking Dumbbell Lunge', 'dumbbell walking lunges'],
  ['catalog:0447', 'EZ-Bar Curl'], ['catalog:9004', 'EZ-Bar Skull Crusher', 'ez bar skullcrusher lying ez bar triceps extension'],
  ['catalog:0577', 'Machine Chest Press'], ['catalog:0606', 'T-Bar Row'],
  ['catalog:0409', 'Single-Leg Dumbbell Calf Raise'], ['catalog:0194', 'Overhead Cable Triceps Extension'],
  ['catalog:9008', 'Cable Glute Kickback', 'cable glute kick back cable hip extension'],
  ['catalog:0748', 'Smith Machine Bench Press'], ['catalog:1326', 'Chin-Up'],
  ['catalog:0594', 'Seated Machine Calf Raise'], ['catalog:9009', 'Hanging Knee Raise', 'hanging bent knee raise'],
  ['catalog:0308', 'Dumbbell Chest Fly'], ['catalog:9010', 'Captain’s Chair Knee Raise', 'captains chair knee raise captain chair bent knee raise'],
  ['catalog:0227', 'Cable Chest Fly'], ['catalog:9012', 'Cable Woodchop', 'cable wood chop cable woodchopper'],
  ['catalog:0596', 'Pec Deck Fly'],
  ['catalog:1299', 'Incline Machine Chest Press'], ['catalog:0238', 'Straight-Arm Cable Pulldown'],
  ['catalog:2285', 'Machine Pullover'], ['catalog:0178', 'Cable Lateral Raise'],
  ['catalog:0584', 'Machine Lateral Raise'], ['catalog:0592', 'Machine Preacher Curl', 'preacher curl'],
  ['catalog:0070', 'Barbell Preacher Curl', 'preacher curl'],
  ['catalog:0451', 'Reverse EZ-Bar Curl'], ['catalog:0607', 'Machine Triceps Extension'],
  ['catalog:0431', 'Dumbbell Step-Up'], ['catalog:0406', 'Dumbbell Shrug'],
  ['catalog:0095', 'Barbell Shrug'], ['catalog:0472', 'Hanging Leg Raise'],
  ['catalog:0979', 'Band Pallof Press'],
  ['catalog:0662', 'Push-Up'], ['catalog:0251', 'Chest Dip'],
  ['catalog:0489', 'Back Extension'], ['catalog:2137', 'Arnold Press'],
  ['catalog:0602', 'Reverse Pec Deck Fly'],
  ['catalog:0401', 'Seated Dumbbell Wrist Curl'], ['catalog:0333', 'Dumbbell Triceps Kickback'],
  ['catalog:0597', 'Hip Abduction Machine'], ['catalog:0598', 'Hip Adduction Machine'],
  ['catalog:0857', 'Ab Wheel Rollout'], ['catalog:0872', 'Reverse Crunch'],
  ['catalog:1391', 'Leg Press Calf Raise'], ['catalog:1452', 'Ab Crunch Machine'],
];

const translations: Record<string, { fr: string; ar: string }> = {
  'catalog:0025': { fr: 'Développé couché à la barre', ar: 'ضغط صدر بالبار' },
  'catalog:0198': { fr: 'Tirage vertical', ar: 'سحب علوي' },
  'catalog:0043': { fr: 'Squat arrière à la barre', ar: 'قرفصاء خلفية بالبار' },
  'catalog:0405': { fr: 'Développé épaules assis aux haltères', ar: 'ضغط كتف جالس بالدمبل' },
  'catalog:0416': { fr: 'Curl aux haltères', ar: 'ثني الذراع بالدمبل' },
  'catalog:0585': { fr: 'Extension des jambes', ar: 'تمديد الساقين' },
  'catalog:0314': { fr: 'Développé incliné aux haltères', ar: 'ضغط صدر مائل بالدمبل' },
  'catalog:0861': { fr: 'Tirage horizontal assis à la poulie', ar: 'سحب كابل جالس' },
  'catalog:0085': { fr: 'Soulevé de terre roumain à la barre', ar: 'رفعة رومانية بالبار' },
  'catalog:0334': { fr: 'Élévation latérale aux haltères', ar: 'رفع جانبي بالدمبل' },
  'catalog:0200': { fr: 'Extension triceps à la corde', ar: 'دفع الترايسبس بالحبل' },
  'catalog:0599': { fr: 'Leg curl assis', ar: 'ثني الساق جالسا' },
  'catalog:0586': { fr: 'Leg curl allongé', ar: 'ثني الساق مستلقيا' },
  'catalog:0175': { fr: 'Crunch à la poulie', ar: 'كرنش بالكابل' },
  'catalog:0292': { fr: 'Rowing unilatéral à l’haltère', ar: 'تجديف دمبل بذراع واحدة' },
  'catalog:0327': { fr: 'Rowing aux haltères, poitrine appuyée', ar: 'تجديف دمبل مع إسناد الصدر' },
  'catalog:9001': { fr: 'Développé militaire debout à la barre', ar: 'ضغط كتف واقف بالبار' },
  'catalog:0378': { fr: 'Oiseau buste penché aux haltères', ar: 'رفرفة خلفية بالدمبل مع انحناء الجذع' },
  'catalog:9002': { fr: 'Face pull à la poulie', ar: 'سحب الحبل نحو الوجه بالكابل' },
  'catalog:9003': { fr: 'Curl au pupitre à la barre EZ', ar: 'ثني الذراع على مقعد الواعظ ببار EZ' },
  'catalog:0201': { fr: 'Extension triceps à la barre droite', ar: 'دفع الترايسبس بالبار المستقيم' },
  'catalog:9004': { fr: 'Extension triceps couchée à la barre EZ', ar: 'تمديد الترايسبس مستلقيا ببار EZ' },
  'catalog:9005': { fr: 'Squat bulgare', ar: 'القرفصاء البلغارية' },
  'catalog:9006': { fr: 'Fente marchée aux haltères', ar: 'اندفاع مشي بالدمبل' },
  'catalog:9007': { fr: 'Hip thrust à la barre', ar: 'دفع الورك بالبار' },
  'catalog:9008': { fr: 'Extension de hanche arrière à la poulie', ar: 'ركل المؤخرة بالكابل' },
  'catalog:9009': { fr: 'Montée de genoux suspendu', ar: 'رفع الركبتين مع التعلق' },
  'catalog:9010': { fr: 'Montée de genoux sur chaise romaine', ar: 'رفع الركبتين على كرسي الكابتن' },
  'catalog:9011': { fr: 'Gainage latéral', ar: 'البلانك الجانبي' },
  'catalog:9012': { fr: 'Rotation diagonale à la poulie', ar: 'تدوير قطري بالكابل' },
  bench: { fr: 'Développé couché', ar: 'ضغط الصدر' },
  squat: { fr: 'Squat', ar: 'القرفصاء' },
  deadlift: { fr: 'Soulevé de terre', ar: 'الرفعة المميتة' },
  shoulder: { fr: 'Développé épaules', ar: 'ضغط الكتف' },
  curl: { fr: 'Curl biceps', ar: 'ثني العضلة ذات الرأسين' },
  pullup: { fr: 'Traction', ar: 'العقلة' },
  lat: { fr: 'Tirage vertical (général)', ar: 'السحب العلوي (عام)' },
  legpress: { fr: 'Presse à jambes', ar: 'ضغط الأرجل' },
  plank: { fr: 'Gainage', ar: 'تمرين البلانك' },
  running: { fr: 'Course à pied', ar: 'الجري' },
};

const seedPriority: readonly [string, string][] = [
  ['legpress', 'Leg Press'], ['pullup', 'Pull-Up'], ['plank', 'Plank'],
  ['bench', 'Bench Press'], ['squat', 'Squat'], ['deadlift', 'Deadlift'],
  ['shoulder', 'Shoulder Press'], ['curl', 'Biceps Curl'], ['lat', 'Lat Pulldown (General)'], ['running', 'Running'],
];

export const exercisePresentation = new Map<string, { rank: number; name: string; aliases: string }>(
  [...common.map(([id, name, aliases], rank) => [id, { rank, name, aliases: aliases ?? '' }] as const),
    ...seedPriority.map(([id, name], index) => [id, { rank: index < 3 ? 12 + index * 7 : 2000 + index, name, aliases: '' }] as const)],
);

export function exerciseDisplayName(exercise: { id: string; name: string; custom?: number | boolean }, language = 'en') {
  if (exercise.custom) return exercise.name;
  const translated = translations[exercise.id];
  if (language === 'fr' && translated) return translated.fr;
  if (language === 'ar' && translated) return translated.ar;
  return exercisePresentation.get(exercise.id)?.name ?? exercise.name;
}

const sqlLiteral = (value: string) => `'${value.replace(/'/g, "''")}'`;
const normalizePresentationText = (value: string) => value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');
/** Small constant VALUES table shared by default and filtered searches. */
export const exercisePresentationSql = `WITH presentation(id, priority, display_name, aliases) AS (VALUES ${
  [...exercisePresentation].map(([id, entry]) => `(${sqlLiteral(id)},${entry.rank},${sqlLiteral(normalizePresentationText(entry.name))},${sqlLiteral(normalizePresentationText([entry.aliases, translations[id]?.fr, translations[id]?.ar].filter(Boolean).join(' ')))})`).join(',')
})`;
