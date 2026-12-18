/** Cubyfit-authored additions. 9001–9012 are reserved local catalog source IDs. */
type Steps = { en: string[]; fr: string[]; ar: string[] };
type EditorialExercise = {
  source_id: string; name: string; category: string; body_part: string; equipment: string;
  muscle_group: string; target_muscle: string; secondary_muscles: string[];
  metric: 'weight_reps' | 'reps' | 'duration'; instructions: Record<string, string>;
  instruction_steps: Steps;
};

function exercise(source_id: string, name: string, category: string, equipment: string,
  target_muscle: string, secondary_muscles: string[], metric: EditorialExercise['metric'], steps: Steps): EditorialExercise {
  return { source_id, name, category, body_part: category, equipment,
    muscle_group: target_muscle, target_muscle, secondary_muscles, metric,
    instructions: Object.fromEntries(Object.entries(steps).map(([language, lines]) => [language, lines.join(' ')])),
    instruction_steps: steps };
}

export const editorialExercises: readonly EditorialExercise[] = [
  exercise('9001', 'standing barbell overhead press', 'shoulders', 'barbell', 'delts', ['triceps', 'upper back'], 'weight_reps', {
    en: ['Stand with feet about shoulder width apart and hold the bar at upper chest height, hands just outside your shoulders.', 'Brace your trunk and press overhead until your arms are extended. Lower the bar with control to the upper chest.'],
    fr: ['Debout, pieds écartés à la largeur des épaules, tenez la barre devant le haut de la poitrine, mains juste au-delà des épaules.', 'Gainez le tronc et poussez la barre au-dessus de la tête. Redescendez-la avec contrôle.'],
    ar: ['قف وقدماك بعرض الكتفين، وأمسك البار أمام أعلى الصدر بقبضة أوسع قليلا من الكتفين.', 'شد الجذع وادفع البار فوق الرأس حتى تمتد الذراعان، ثم أنزله بتحكم إلى أعلى الصدر.'],
  }),
  exercise('9002', 'cable face pull', 'shoulders', 'cable', 'rear delts', ['trapezius', 'rhomboids', 'rotator cuff'], 'weight_reps', {
    en: ['Attach a rope to a pulley around face height and grasp its ends with palms facing in.', 'Pull the rope toward your face, separating the ends and drawing your elbows outward. Return slowly without shrugging.'],
    fr: ['Fixez une corde à une poulie à hauteur du visage et saisissez les extrémités, paumes vers l’intérieur.', 'Tirez la corde vers le visage en écartant les mains et les coudes. Revenez lentement sans hausser les épaules.'],
    ar: ['ثبت حبلا في بكرة بمستوى الوجه وأمسك طرفيه وراحتا اليدين للداخل.', 'اسحب الحبل نحو الوجه مع إبعاد الطرفين والمرفقين، ثم عد ببطء دون رفع الكتفين.'],
  }),
  exercise('9003', 'ez-bar preacher curl', 'upper arms', 'ez barbell', 'biceps', ['brachialis', 'forearms'], 'weight_reps', {
    en: ['Sit at a preacher bench with your upper arms supported on the pad and hold an EZ-bar with an underhand grip.', 'Curl the bar toward your shoulders without lifting your upper arms. Lower it with control.'],
    fr: ['Assis au pupitre, appuyez le haut des bras sur le coussin et tenez la barre EZ en supination.', 'Fléchissez les coudes sans décoller les bras du coussin, puis redescendez avec contrôle.'],
    ar: ['اجلس على مقعد الواعظ وأسند العضدين على الوسادة وأمسك بار EZ بقبضة سفلية.', 'اثن المرفقين لرفع البار نحو الكتفين دون رفع العضدين، ثم أنزله بتحكم.'],
  }),
  exercise('9004', 'ez-bar skull crusher', 'upper arms', 'ez barbell', 'triceps', ['forearms'], 'weight_reps', {
    en: ['Lie on a flat bench holding an EZ-bar above your chest with arms extended.', 'Keep upper arms mostly still as you bend your elbows and lower the bar toward your forehead or just behind your head. Extend your elbows to return.'],
    fr: ['Allongé sur un banc plat, tenez la barre EZ au-dessus de la poitrine, bras tendus.', 'Gardez les bras presque immobiles, fléchissez les coudes pour descendre la barre vers le front ou derrière la tête, puis tendez les coudes.'],
    ar: ['استلق على مقعد مستو وأمسك بار EZ فوق الصدر والذراعان ممدودتان.', 'ثبت العضدين تقريبا واثن المرفقين لإنزال البار نحو الجبهة أو خلف الرأس، ثم مدد المرفقين.'],
  }),
  exercise('9005', 'bulgarian split squat', 'upper legs', 'body weight', 'quads', ['glutes', 'adductors'], 'reps', {
    en: ['Stand a step in front of a bench and rest the top of your rear foot on it.', 'Bend your front knee and lower your hips while keeping most of your weight on the front leg. Push through the front foot to stand; repeat on both sides.'],
    fr: ['Placez-vous à un pas devant un banc et posez le dessus du pied arrière sur le banc.', 'Fléchissez le genou avant et descendez les hanches en gardant l’appui sur la jambe avant. Remontez par le pied avant et changez de côté.'],
    ar: ['قف على بعد خطوة من مقعد وضع أعلى القدم الخلفية عليه.', 'اثن الركبة الأمامية وأنزل الوركين مع إبقاء معظم الوزن على الساق الأمامية. ادفع بالقدم الأمامية للعودة وكرر على الجانبين.'],
  }),
  exercise('9006', 'walking dumbbell lunge', 'upper legs', 'dumbbell', 'quads', ['glutes', 'adductors', 'hamstrings'], 'weight_reps', {
    en: ['Stand tall with a dumbbell in each hand at your sides.', 'Step forward and lower until both knees bend comfortably. Push through the front foot, bring the rear leg forward into the next lunge, and alternate legs.'],
    fr: ['Debout, tenez un haltère dans chaque main le long du corps.', 'Faites un pas en avant et fléchissez les deux genoux. Poussez sur le pied avant, avancez l’autre jambe et alternez.'],
    ar: ['قف منتصبا وامسك دمبل في كل يد بجانب الجسم.', 'اخط إلى الأمام واثن الركبتين، ثم ادفع بالقدم الأمامية وتقدم بالساق الخلفية إلى الاندفاع التالي مع التبديل.'],
  }),
  exercise('9007', 'barbell hip thrust', 'upper legs', 'barbell', 'glutes', ['hamstrings', 'adductors'], 'weight_reps', {
    en: ['Sit on the floor with your upper back against a stable bench, knees bent, feet flat, and a padded barbell across your hips.', 'Drive through your feet to lift your hips until your trunk and thighs align. Pause briefly, then lower with control.'],
    fr: ['Assis au sol, haut du dos contre un banc stable, genoux fléchis et pieds au sol, placez une barre rembourrée sur les hanches.', 'Poussez dans les pieds pour lever les hanches jusqu’à aligner le tronc et les cuisses, puis redescendez avec contrôle.'],
    ar: ['اجلس على الأرض وأعلى ظهرك على مقعد ثابت، والركبتان مثنيتان والقدمان على الأرض، وضع بارا مبطنا فوق الوركين.', 'ادفع بالقدمين لرفع الوركين حتى يستقيم الجذع مع الفخذين، ثم أنزل بتحكم.'],
  }),
  exercise('9008', 'cable glute kickback', 'upper legs', 'cable', 'glutes', ['hamstrings'], 'weight_reps', {
    en: ['Attach an ankle cuff to a low cable and stand facing the machine while holding it for balance.', 'Keep a slight bend in the working knee and extend that leg backward from the hip without arching your back. Return slowly and switch legs.'],
    fr: ['Fixez une sangle de cheville à une poulie basse et tenez la machine pour garder l’équilibre.', 'En gardant le genou légèrement fléchi, tendez la jambe vers l’arrière depuis la hanche sans cambrer le dos. Revenez lentement et changez de jambe.'],
    ar: ['ثبت رباط الكاحل في بكرة منخفضة وامسك الجهاز للتوازن.', 'مع ثني خفيف للركبة، مد الساق إلى الخلف من الورك دون تقويس الظهر، ثم عد ببطء وبدل الساق.'],
  }),
  exercise('9009', 'hanging knee raise', 'waist', 'body weight', 'abs', ['hip flexors', 'obliques'], 'reps', {
    en: ['Hang from a pull-up bar with arms extended and legs together.', 'Bend your knees and bring them toward your chest, curling your pelvis upward. Lower slowly without swinging.'],
    fr: ['Suspendez-vous à une barre de traction, bras tendus et jambes rapprochées.', 'Fléchissez les genoux vers la poitrine en enroulant le bassin vers le haut. Redescendez lentement sans balancer.'],
    ar: ['تعلق ببار العقلة والذراعان ممدودتان والساقان متقاربتان.', 'اثن الركبتين نحو الصدر مع لف الحوض للأعلى، ثم أنزل ببطء دون تأرجح.'],
  }),
  exercise('9010', 'captains chair knee raise', 'waist', 'body weight', 'abs', ['hip flexors', 'obliques'], 'reps', {
    en: ['Support your forearms on the captain’s chair pads with your back against the support and legs hanging.', 'Bend your knees and lift them toward your chest, curling your pelvis upward. Lower slowly without swinging.'],
    fr: ['Posez les avant-bras sur les appuis de la chaise romaine, le dos contre le dossier et les jambes pendantes.', 'Fléchissez les genoux vers la poitrine en enroulant le bassin. Redescendez lentement sans balancer.'],
    ar: ['أسند ساعديك على مسندي كرسي الكابتن وظهرك على المسند مع تدلي الساقين.', 'اثن الركبتين نحو الصدر مع لف الحوض، ثم أنزل ببطء دون تأرجح.'],
  }),
  exercise('9011', 'side plank', 'waist', 'body weight', 'obliques', ['abs', 'glutes'], 'duration', {
    en: ['Lie on one side with your forearm under your shoulder and legs extended.', 'Lift your hips so your body forms a straight line. Hold the position while breathing steadily, then repeat on the other side.'],
    fr: ['Allongez-vous sur le côté, avant-bras sous l’épaule et jambes tendues.', 'Levez les hanches pour aligner le corps. Maintenez la position en respirant régulièrement, puis changez de côté.'],
    ar: ['استلق على جانبك والساعد تحت الكتف والساقان ممدودتان.', 'ارفع الوركين حتى يستقيم الجسم. اثبت مع التنفس بانتظام ثم كرر على الجانب الآخر.'],
  }),
  exercise('9012', 'cable woodchop', 'waist', 'cable', 'obliques', ['abs', 'shoulders'], 'weight_reps', {
    en: ['Set a cable handle above shoulder height and stand sideways to the pulley, holding the handle with both hands.', 'Pull diagonally across your body toward the opposite hip while rotating your trunk under control. Return slowly and repeat on both sides.'],
    fr: ['Placez une poignée de poulie au-dessus de l’épaule et tenez-vous de côté, les deux mains sur la poignée.', 'Tirez en diagonale vers la hanche opposée en tournant le tronc avec contrôle. Revenez lentement et changez de côté.'],
    ar: ['اضبط مقبض الكابل أعلى من الكتف وقف جانبيا مع إمساكه بكلتا اليدين.', 'اسحب قطريا عبر الجسم نحو الورك المقابل مع تدوير الجذع بتحكم، ثم عد ببطء وكرر على الجانبين.'],
  }),
];

/** Existing catalog records whose source muscle group describes an assisting muscle. */
export const editorialMuscleCorrections: Readonly<Record<string, string>> = {
  '0327': 'upper back', '0378': 'shoulders', '0201': 'triceps',
};
