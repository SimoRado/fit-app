import { Language } from './types';

export const strings = {
  en: { home: 'Home', nutrition: 'Nutrition', habits: 'Habits', workouts: 'Workouts', progress: 'Progress', profile: 'Profile', missions: 'Missions', weight: 'Weight', motivation: 'Motivation', add: 'Add', save: 'Save', delete: 'Delete', edit: 'Edit', cancel: 'Cancel', today: 'Today', history: 'History', completed: 'Completed', remaining: 'Remaining', settings: 'Settings', name: 'Name', date: 'Date', notes: 'Notes', goal: 'Goal', none: 'Nothing recorded yet', onboarding: 'Your starting point', continue: 'Continue', create: 'Create', back: 'Back' },
  fr: { home: 'Accueil', nutrition: 'Nutrition', habits: 'Habitudes', workouts: 'Entraînements', progress: 'Progrès', profile: 'Profil', missions: 'Missions', weight: 'Poids', motivation: 'Motivation', add: 'Ajouter', save: 'Enregistrer', delete: 'Supprimer', edit: 'Modifier', cancel: 'Annuler', today: "Aujourd’hui", history: 'Historique', completed: 'Terminé', remaining: 'Restant', settings: 'Paramètres', name: 'Nom', date: 'Date', notes: 'Notes', goal: 'Objectif', none: 'Aucune donnée', onboarding: 'Votre point de départ', continue: 'Continuer', create: 'Créer', back: 'Retour' },
  ar: { home: 'الرئيسية', nutrition: 'التغذية', habits: 'العادات', workouts: 'التمارين', progress: 'التقدم', profile: 'الملف الشخصي', missions: 'المهام', weight: 'الوزن', motivation: 'التحفيز', add: 'إضافة', save: 'حفظ', delete: 'حذف', edit: 'تعديل', cancel: 'إلغاء', today: 'اليوم', history: 'السجل', completed: 'مكتمل', remaining: 'متبقٍ', settings: 'الإعدادات', name: 'الاسم', date: 'التاريخ', notes: 'ملاحظات', goal: 'الهدف', none: 'لا توجد بيانات بعد', onboarding: 'نقطة البداية', continue: 'متابعة', create: 'إنشاء', back: 'رجوع' },
} as const;
export type Key = keyof typeof strings.en;
export const t = (language: Language, key: Key) => strings[language][key];

const phrases: Record<string, Partial<Record<Language, string>>> = Object.assign({},
  {'Home': { fr: 'Accueil', ar: 'الرئيسية' }, 'Habits': { fr: 'Habitudes', ar: 'العادات' }, 'Workouts': { fr: 'Entraînements', ar: 'التمارين' }, 'Progress': { fr: 'Progrès', ar: 'التقدم' }, 'Profile': { fr: 'Profil', ar: 'الملف الشخصي' }, 'Profile & settings': { fr: 'Profil et paramètres', ar: 'الملف الشخصي والإعدادات' }, 'Missions': { fr: 'Missions', ar: 'المهام' }, 'Daily missions': { fr: 'Missions du jour', ar: 'المهام اليومية' }, 'Weight & measurements': { fr: 'Poids et mensurations', ar: 'الوزن والقياسات' }, 'Motivation': { fr: 'Motivation', ar: 'التحفيز' }, 'Reminders': { fr: 'Rappels', ar: 'التذكيرات' }},
  {'Add': { fr: 'Ajouter', ar: 'إضافة' }, 'Save': { fr: 'Enregistrer', ar: 'حفظ' }, 'Save profile': { fr: 'Enregistrer le profil', ar: 'حفظ الملف الشخصي' }, 'Save habit': { fr: 'Enregistrer l’habitude', ar: 'حفظ العادة' }, 'Save workout': { fr: 'Enregistrer la séance', ar: 'حفظ التمرين' }, 'Save time': { fr: 'Enregistrer l’heure', ar: 'حفظ الوقت' }, 'Delete': { fr: 'Supprimer', ar: 'حذف' }, 'Edit': { fr: 'Modifier', ar: 'تعديل' }, 'Cancel': { fr: 'Annuler', ar: 'إلغاء' }, 'Today': { fr: 'Aujourd’hui', ar: 'اليوم' }, 'History': { fr: 'Historique', ar: 'السجل' }, 'Completed': { fr: 'Terminé', ar: 'مكتمل' }, 'Draft': { fr: 'Brouillon', ar: 'مسودة' }, 'Remaining': { fr: 'Restant', ar: 'متبقٍ' }, 'Settings': { fr: 'Paramètres', ar: 'الإعدادات' }, 'Name': { fr: 'Nom', ar: 'الاسم' }, 'Date': { fr: 'Date', ar: 'التاريخ' }, 'Notes': { fr: 'Notes', ar: 'ملاحظات' }, 'Goal': { fr: 'Objectif', ar: 'الهدف' }, 'Nothing recorded yet': { fr: 'Aucune donnée enregistrée pour le moment', ar: 'لا توجد بيانات مسجلة حتى الآن' }, 'Your starting point': { fr: 'Votre point de départ', ar: 'نقطة البداية' }, 'Continue': { fr: 'Continuer', ar: 'متابعة' }, 'Create': { fr: 'Créer', ar: 'إنشاء' }, 'Back': { fr: 'Retour', ar: 'رجوع' }},
  {'Progress over perfection.': { fr: 'La régularité compte plus que la perfection.', ar: 'الاستمرار أهم من الكمال.' }, 'Progress over perfection. Become better, one day at a time.': { fr: 'La régularité compte plus que la perfection. Avancez un jour après l’autre.', ar: 'الاستمرار أهم من الكمال. تحسّن يومًا بعد يوم.' }, 'Daily progress': { fr: 'Progrès du jour', ar: 'تقدم اليوم' }, 'objectives': { fr: 'objectifs', ar: 'أهداف' }, 'Based on scheduled habits and active daily missions. Workouts appear in mission progress.': { fr: 'Calculé à partir des habitudes prévues et des missions quotidiennes actives. Les séances sont prises en compte dans les missions.', ar: 'يُحسب بناءً على العادات المجدولة والمهام اليومية النشطة. وتُحتسب التمارين ضمن المهام.' }, 'Consistency streak': { fr: 'Série de régularité', ar: 'سلسلة الالتزام' }, 'completed days': { fr: 'jours accomplis', ar: 'أيام مكتملة' }, "Today's habits": { fr: 'Habitudes du jour', ar: 'عادات اليوم' }, 'Create habit': { fr: 'Créer une habitude', ar: 'إنشاء عادة' }, 'View missions': { fr: 'Voir les missions', ar: 'عرض المهام' }, 'Workout:': { fr: 'Séance :', ar: 'التمرين:' }, 'Completed today': { fr: 'Terminée aujourd’hui', ar: 'مكتمل اليوم' }, 'No completed workout today': { fr: 'Aucune séance terminée aujourd’hui', ar: 'لا يوجد تمرين مكتمل اليوم' }, 'Latest:': { fr: 'Dernière séance :', ar: 'الأحدث:' }, 'None yet': { fr: 'Aucune pour le moment', ar: 'لا يوجد بعد' }, 'Weight:': { fr: 'Poids :', ar: 'الوزن:' }, 'No entries yet': { fr: 'Aucune mesure pour le moment', ar: 'لا توجد قياسات بعد' }, 'Target:': { fr: 'Objectif :', ar: 'الهدف:' }, 'Not set': { fr: 'Non défini', ar: 'غير محدد' }, 'Change:': { fr: 'Évolution :', ar: 'التغير:' }, 'Another card': { fr: 'Autre carte', ar: 'بطاقة أخرى' }, 'Motivation center': { fr: 'Espace motivation', ar: 'مساحة التحفيز' }, 'Open progress': { fr: 'Voir les progrès', ar: 'عرض التقدم' }},
  {'Activity period': { fr: 'Période', ar: 'الفترة' }, 'Last 7 days': { fr: '7 derniers jours', ar: 'آخر 7 أيام' }, 'Last 30 days': { fr: '30 derniers jours', ar: 'آخر 30 يومًا' }, 'Last 90 days': { fr: '90 derniers jours', ar: 'آخر 90 يومًا' }, 'Habits': { fr: 'Habitudes', ar: 'العادات' }, 'scheduled habit targets completed': { fr: 'objectifs d’habitude prévus accomplis', ar: 'أهداف العادات المجدولة المكتملة' }, 'Current streak': { fr: 'Série actuelle', ar: 'السلسلة الحالية' }, 'Longest': { fr: 'Record', ar: 'الأطول' }, 'this week': { fr: 'cette semaine', ar: 'هذا الأسبوع' }, 'this month': { fr: 'ce mois-ci', ar: 'هذا الشهر' }, 'total': { fr: 'au total', ar: 'الإجمالي' }, 'completed sessions': { fr: 'séances terminées', ar: 'تمارين مكتملة' }, 'training minutes': { fr: 'minutes d’entraînement', ar: 'دقائق التدريب' }, 'peak': { fr: 'maximum', ar: 'أعلى عدد' }, 'in one week': { fr: 'en une semaine', ar: 'في أسبوع واحد' }, 'Sessions per week': { fr: 'Séances par semaine', ar: 'التمارين أسبوعيًا' }, 'Latest in period:': { fr: 'Dernière mesure de la période :', ar: 'أحدث قياس في الفترة:' }, 'Change': { fr: 'Évolution', ar: 'التغير' }, 'Progress toward target:': { fr: 'Progression vers l’objectif :', ar: 'التقدم نحو الهدف:' }, 'Weight history and chart': { fr: 'Historique et graphique du poids', ar: 'سجل الوزن والرسم البياني' }, 'daily and weekly mission periods complete': { fr: 'périodes de mission quotidiennes et hebdomadaires terminées', ar: 'فترات المهام اليومية والأسبوعية المكتملة' }, 'Today:': { fr: 'Aujourd’hui :', ar: 'اليوم:' }, 'daily missions complete': { fr: 'missions quotidiennes terminées', ar: 'مهام يومية مكتملة' }, 'Open missions': { fr: 'Ouvrir les missions', ar: 'فتح المهام' }, 'All-time exercise records': { fr: 'Records personnels', ar: 'الأرقام الشخصية' }, 'Activity summary': { fr: 'Résumé de l’activité', ar: 'ملخص النشاط' }, 'active days out of': { fr: 'jours actifs sur', ar: 'أيام نشطة من أصل' }, 'habit targets': { fr: 'objectifs d’habitude', ar: 'أهداف العادات' }, 'workouts': { fr: 'séances', ar: 'تمارين' }, 'weight entry': { fr: 'mesure de poids', ar: 'قياس وزن' }, 'No completed workout sessions in this period.': { fr: 'Aucune séance terminée pendant cette période.', ar: 'لا توجد تمارين مكتملة خلال هذه الفترة.' }, 'Add another entry in this period to draw a trend.': { fr: 'Ajoutez une autre mesure pendant cette période pour afficher une tendance.', ar: 'أضف قياسًا آخر خلال هذه الفترة لعرض التغير.' }, 'No weight entries in this period.': { fr: 'Aucune mesure de poids pendant cette période.', ar: 'لا توجد قياسات وزن خلال هذه الفترة.' }, 'No activity recorded in this period.': { fr: 'Aucune activité enregistrée pendant cette période.', ar: 'لا يوجد نشاط مسجل خلال هذه الفترة.' }},
  {'Create habit': { fr: 'Créer une habitude', ar: 'إنشاء عادة' }, 'Edit habit': { fr: 'Modifier l’habitude', ar: 'تعديل العادة' }, 'Habit name': { fr: 'Nom de l’habitude', ar: 'اسم العادة' }, 'Description (optional)': { fr: 'Description (facultatif)', ar: 'الوصف (اختياري)' }, 'Category': { fr: 'Catégorie', ar: 'الفئة' }, 'Icon or emoji': { fr: 'Icône ou emoji', ar: 'رمز أو إيموجي' }, 'Frequency': { fr: 'Fréquence', ar: 'التكرار' }, 'Weekdays (0=Sun, 1=Mon, … 6=Sat)': { fr: 'Jours (0=dim., 1=lun., … 6=sam.)', ar: 'أيام الأسبوع (0=الأحد، 1=الاثنين، … 6=السبت)' }, 'Days per week': { fr: 'Jours par semaine', ar: 'أيام في الأسبوع' }, 'Start date (YYYY-MM-DD)': { fr: 'Date de début (AAAA-MM-JJ)', ar: 'تاريخ البدء (سنة-شهر-يوم)' }, 'Reminder time (HH:MM, optional)': { fr: 'Heure du rappel (HH:MM, facultatif)', ar: 'وقت التذكير (ساعة:دقيقة، اختياري)' }, 'Restore habit': { fr: 'Réactiver l’habitude', ar: 'استعادة العادة' }, 'Archive habit': { fr: 'Archiver l’habitude', ar: 'أرشفة العادة' }, 'Delete habit': { fr: 'Supprimer l’habitude', ar: 'حذف العادة' }, 'A weekly target counts completions over the local Monday–Sunday week.': { fr: 'L’objectif hebdomadaire compte les réalisations du lundi au dimanche selon votre calendrier local.', ar: 'يُحتسب الهدف الأسبوعي من الاثنين إلى الأحد وفق التقويم المحلي.' }, 'Complete today': { fr: 'Terminer aujourd’hui', ar: 'إكمال اليوم' }, 'Undo completion': { fr: 'Annuler la réalisation', ar: 'التراجع عن الإكمال' }, 'History': { fr: 'Historique', ar: 'السجل' }, 'streak': { fr: 'série', ar: 'سلسلة' }, 'No habits scheduled today. Create one or check your schedule.': { fr: 'Aucune habitude prévue aujourd’hui. Créez-en une ou vérifiez votre planning.', ar: 'لا توجد عادات مجدولة اليوم. أنشئ عادة أو راجع جدولك.' }, 'All habits': { fr: 'Toutes les habitudes', ar: 'كل العادات' }, '(archived)': { fr: '(archivée)', ar: '(مؤرشفة)' }},
  {'Log workout': { fr: 'Enregistrer une séance', ar: 'تسجيل تمرين' }, 'Edit workout': { fr: 'Modifier la séance', ar: 'تعديل التمرين' }, 'Workout name': { fr: 'Nom de la séance', ar: 'اسم التمرين' }, 'Date (YYYY-MM-DD)': { fr: 'Date (AAAA-MM-JJ)', ar: 'التاريخ (سنة-شهر-يوم)' }, 'Start time (HH:MM local)': { fr: 'Heure de début (HH:MM locale)', ar: 'وقت البدء المحلي (ساعة:دقيقة)' }, 'Duration (minutes, optional)': { fr: 'Durée (minutes, facultatif)', ar: 'المدة (بالدقائق، اختياري)' }, 'Status': { fr: 'Statut', ar: 'الحالة' }, 'Exercises and sets': { fr: 'Exercices et séries', ar: 'التمارين والمجموعات' }, 'Set': { fr: 'Série', ar: 'مجموعة' }, 'Seconds': { fr: 'Secondes', ar: 'ثوانٍ' }, 'Reps': { fr: 'Répétitions', ar: 'تكرارات' }, 'Weight kg (blank for bodyweight)': { fr: 'Poids en kg (laisser vide au poids du corps)', ar: 'الوزن بالكغ (اتركه فارغًا لوزن الجسم)' }, 'Set note': { fr: 'Note sur la série', ar: 'ملاحظة المجموعة' }, 'Remove set': { fr: 'Supprimer la série', ar: 'حذف المجموعة' }, 'Add set': { fr: 'Ajouter une série', ar: 'إضافة مجموعة' }, 'Remove exercise': { fr: 'Supprimer l’exercice', ar: 'حذف التمرين' }, 'Add exercise': { fr: 'Ajouter un exercice', ar: 'إضافة تمرين' }, 'Custom exercise name': { fr: 'Nom de l’exercice personnalisé', ar: 'اسم التمرين المخصص' }, 'Create custom exercise': { fr: 'Créer un exercice personnalisé', ar: 'إنشاء تمرين مخصص' }, 'Saving…': { fr: 'Enregistrement…', ar: 'جارٍ الحفظ…' }, 'Only completed sessions with at least one recorded set count in these totals.': { fr: 'Seules les séances terminées avec au moins une série enregistrée sont comptées.', ar: 'تُحتسب التمارين المكتملة التي تتضمن مجموعة مسجلة واحدة على الأقل.' }, 'Mark today as rest day': { fr: 'Marquer aujourd’hui comme jour de repos', ar: 'تسجيل اليوم كيوم راحة' }, 'Undo rest day': { fr: 'Annuler le jour de repos', ar: 'إلغاء يوم الراحة' }, 'Routines': { fr: 'Programmes', ar: 'الروتينات' }, 'Create routine': { fr: 'Créer un programme', ar: 'إنشاء روتين' }, 'Start': { fr: 'Démarrer', ar: 'بدء' }, 'Session history': { fr: 'Historique des séances', ar: 'سجل التمارين' }, 'Open / edit': { fr: 'Ouvrir / modifier', ar: 'فتح / تعديل' }},
  {'Pause': { fr: 'Pause', ar: 'إيقاف مؤقت' }, 'Resume': { fr: 'Reprendre', ar: 'استئناف' }, 'Finish': { fr: 'Terminer', ar: 'إنهاء' }, 'Finish workout': { fr: 'Terminer la séance', ar: 'إنهاء التمرين' }, 'Resume Workout': { fr: 'Reprendre la séance', ar: 'استئناف التمرين' }, 'Workout in progress': { fr: 'Séance en cours', ar: 'تمرين قيد التنفيذ' }, 'Workout in progress · Running': { fr: 'Séance en cours · En cours', ar: 'التمرين جارٍ · مستمر' }, 'Workout in progress · Paused': { fr: 'Séance en cours · En pause', ar: 'التمرين جارٍ · متوقف مؤقتًا' }, 'Paused': { fr: 'En pause', ar: 'متوقف مؤقتًا' }, 'Workout already in progress': { fr: 'Une séance est déjà en cours', ar: 'يوجد تمرين قيد التنفيذ' }, 'You already have a workout in progress.': { fr: 'Une séance est déjà en cours.', ar: 'لديك تمرين قيد التنفيذ.' }, 'Continue Current Workout': { fr: 'Continuer la séance actuelle', ar: 'متابعة التمرين الحالي' }, 'Save and Exit': { fr: 'Enregistrer et quitter', ar: 'حفظ وخروج' }, 'Discard workout': { fr: 'Abandonner la séance', ar: 'تجاهل التمرين' }, 'Discard workout?': { fr: 'Abandonner cette séance ?', ar: 'هل تريد تجاهل التمرين؟' }, 'This removes this unfinished workout and its set progress. Saved routines and completed workout history are not changed.': { fr: 'Cette action supprime cette séance inachevée et ses séries. Les programmes et l’historique terminé restent inchangés.', ar: 'سيؤدي هذا إلى حذف التمرين غير المكتمل ومجموعاته، دون تغيير الروتينات أو سجل التمارين المكتملة.' }, 'Only completed sets count toward workout statistics and records.': { fr: 'Seules les séries terminées comptent dans les statistiques et les records.', ar: 'تُحتسب المجموعات المكتملة فقط في الإحصاءات والأرقام القياسية.' }, 'Opening workout…': { fr: 'Ouverture de la séance…', ar: 'جارٍ فتح التمرين…' }, 'Your current workout is shown above.': { fr: 'Votre séance actuelle est affichée ci-dessus.', ar: 'يظهر تمرينك الحالي أعلاه.' }},
  {'Weight history': { fr: 'Historique du poids', ar: 'سجل الوزن' }, 'Latest:': { fr: 'Dernier poids :', ar: 'أحدث وزن:' }, 'Starting:': { fr: 'Au départ :', ar: 'وزن البداية:' }, 'Target:': { fr: 'Objectif :', ar: 'الهدف:' }, 'Change:': { fr: 'Évolution :', ar: 'التغير:' }, 'Needs two entries': { fr: 'Deux mesures sont nécessaires', ar: 'يلزم قياسان' }, 'Body measurements': { fr: 'Mensurations', ar: 'قياسات الجسم' }, 'Edit weight': { fr: 'Modifier le poids', ar: 'تعديل الوزن' }, 'Weight (kg)': { fr: 'Poids (kg)', ar: 'الوزن (كغ)' }, 'Note (optional)': { fr: 'Note (facultatif)', ar: 'ملاحظة (اختياري)' }, 'Edit measurement': { fr: 'Modifier la mensuration', ar: 'تعديل القياس' }, 'Type': { fr: 'Type', ar: 'النوع' }, 'Custom': { fr: 'Personnalisé', ar: 'مخصص' }, 'Value': { fr: 'Valeur', ar: 'القيمة' }, 'Unit': { fr: 'Unité', ar: 'الوحدة' }},
  {'Create mission': { fr: 'Créer une mission', ar: 'إنشاء مهمة' }, 'Edit mission': { fr: 'Modifier la mission', ar: 'تعديل المهمة' }, 'Mission title': { fr: 'Titre de la mission', ar: 'عنوان المهمة' }, 'Completion source': { fr: 'Source de progression', ar: 'مصدر الإنجاز' }, 'Target count': { fr: 'Nombre cible', ar: 'العدد المستهدف' }, 'Period': { fr: 'Période', ar: 'الفترة' }, 'Complete': { fr: 'Terminer', ar: 'إكمال' }, 'Undo': { fr: 'Annuler', ar: 'تراجع' }, 'In progress': { fr: 'En cours', ar: 'قيد التنفيذ' }, 'Recent completion:': { fr: 'Réalisations récentes :', ar: 'الإنجازات الأخيرة:' }, 'No completed days in the last 7 days': { fr: 'Aucune journée terminée sur les 7 derniers jours', ar: 'لا توجد أيام مكتملة خلال آخر 7 أيام' }, 'Create a manual or activity-based mission.': { fr: 'Créez une mission manuelle ou liée à une activité.', ar: 'أنشئ مهمة يدوية أو مرتبطة بنشاط.' }},
  {'Your starting point': { fr: 'Votre point de départ', ar: 'نقطة البداية' }, 'Display name': { fr: 'Nom affiché', ar: 'الاسم المعروض' }, 'Date of birth (YYYY-MM-DD)': { fr: 'Date de naissance (AAAA-MM-JJ)', ar: 'تاريخ الميلاد (سنة-شهر-يوم)' }, 'Height (cm)': { fr: 'Taille (cm)', ar: 'الطول (سم)' }, 'Current weight (kg)': { fr: 'Poids actuel (kg)', ar: 'الوزن الحالي (كغ)' }, 'Target weight (kg, optional)': { fr: 'Poids cible (kg, facultatif)', ar: 'الوزن المستهدف (كغ، اختياري)' }, 'Experience': { fr: 'Expérience', ar: 'الخبرة' }, 'Fitness goal': { fr: 'Objectif sportif', ar: 'الهدف الرياضي' }, 'Fitness goal:': { fr: 'Objectif sportif :', ar: 'الهدف الرياضي:' }, 'Personal growth goals': { fr: 'Objectifs de développement personnel', ar: 'أهداف التطور الشخصي' }, 'Language': { fr: 'Langue', ar: 'اللغة' }, 'Beginner': { fr: 'Débutant', ar: 'مبتدئ' }, 'Intermediate': { fr: 'Intermédiaire', ar: 'متوسط' }, 'Advanced': { fr: 'Avancé', ar: 'متقدم' }, 'Lose weight': { fr: 'Perdre du poids', ar: 'إنقاص الوزن' }, 'Gain muscle': { fr: 'Prendre du muscle', ar: 'زيادة الكتلة العضلية' }, 'Improve general fitness': { fr: 'Améliorer ma forme générale', ar: 'تحسين اللياقة العامة' }, 'Maintain current fitness': { fr: 'Maintenir ma forme actuelle', ar: 'الحفاظ على اللياقة الحالية' }, 'Build discipline': { fr: 'Renforcer ma discipline', ar: 'تعزيز الانضباط' }, 'Improve consistency': { fr: 'Gagner en régularité', ar: 'تعزيز الاستمرارية' }, 'Build healthier habits': { fr: 'Adopter de meilleures habitudes', ar: 'اكتساب عادات صحية' }, 'Improve productivity': { fr: 'Améliorer ma productivité', ar: 'تحسين الإنتاجية' }},
  {'Habit history': { fr: 'Historique de l’habitude', ar: 'سجل العادة' }, 'Current streak:': { fr: 'Série actuelle :', ar: 'السلسلة الحالية:' }, 'Longest streak:': { fr: 'Plus longue série :', ar: 'أطول سلسلة:' }, 'Total completions:': { fr: 'Total des réalisations :', ar: 'إجمالي مرات الإكمال:' }},
  {'Delete routine?': { fr: 'Supprimer le programme ?', ar: 'حذف الروتين؟' }, 'Delete workout?': { fr: 'Supprimer la séance ?', ar: 'حذف التمرين؟' }, 'Delete mission?': { fr: 'Supprimer la mission ?', ar: 'حذف المهمة؟' }, 'Delete weight entry?': { fr: 'Supprimer cette mesure de poids ?', ar: 'حذف قياس الوزن؟' }, 'Delete measurement?': { fr: 'Supprimer cette mensuration ?', ar: 'حذف القياس؟' }, 'Delete habit and its history?': { fr: 'Supprimer l’habitude et son historique ?', ar: 'حذف العادة وسجلها؟' }, 'This cannot be undone.': { fr: 'Cette action est irréversible.', ar: 'لا يمكن التراجع عن هذا الإجراء.' }, 'Delete all local data?': { fr: 'Supprimer toutes les données locales ?', ar: 'حذف كل البيانات المحلية؟' }, 'This removes your profile and all tracking records from this device.': { fr: 'Votre profil et toutes les données de suivi seront supprimés de cet appareil.', ar: 'سيُحذف ملفك الشخصي وجميع سجلات التتبع من هذا الجهاز.' }, 'Delete all data': { fr: 'Tout supprimer', ar: 'حذف كل البيانات' }, 'Please check your entry': { fr: 'Vérifiez les informations saisies', ar: 'يرجى مراجعة البيانات المدخلة' }, 'Saved': { fr: 'Enregistré', ar: 'تم الحفظ' }, 'Profile updated.': { fr: 'Profil mis à jour.', ar: 'تم تحديث الملف الشخصي.' }, 'Local profile · no account required': { fr: 'Profil local · aucun compte nécessaire', ar: 'ملف شخصي محلي · لا حاجة إلى حساب' }, 'Reminder settings': { fr: 'Paramètres des rappels', ar: 'إعدادات التذكيرات' }, 'Delete all local data': { fr: 'Supprimer toutes les données locales', ar: 'حذف كل البيانات المحلية' }},
  {'Reminders use your device’s local time. Permission is requested only when you enable one.': { fr: 'Les rappels suivent l’heure locale de votre appareil. L’autorisation est demandée lorsque vous activez un rappel.', ar: 'تعمل التذكيرات وفق التوقيت المحلي لجهازك. سيُطلب الإذن عند تفعيل أحدها.' }, 'Reminders use your device\'s local time. Permission is requested only when you enable one.': { fr: 'Les rappels suivent l’heure locale de votre appareil. L’autorisation est demandée lorsque vous activez un rappel.', ar: 'تعمل التذكيرات وفق التوقيت المحلي لجهازك. سيُطلب الإذن عند تفعيل أحدها.' }, 'Habit reminders': { fr: 'Rappels d’habitude', ar: 'تذكيرات العادات' }, 'Workout reminders': { fr: 'Rappels d’entraînement', ar: 'تذكيرات التمارين' }, 'Motivation reminders': { fr: 'Rappels de motivation', ar: 'تذكيرات التحفيز' }, 'Enable': { fr: 'Activer', ar: 'تفعيل' }, 'Disable': { fr: 'Désactiver', ar: 'إيقاف' }, 'Time (HH:MM)': { fr: 'Heure (HH:MM)', ar: 'الوقت (ساعة:دقيقة)' }, 'Set each habit’s time in its edit screen.': { fr: 'Définissez l’heure de chaque habitude dans son écran de modification.', ar: 'حدد وقت كل عادة من شاشة تعديلها.' }, 'Set each habit\'s time in its edit screen.': { fr: 'Définissez l’heure de chaque habitude dans son écran de modification.', ar: 'حدد وقت كل عادة من شاشة تعديلها.' }},
  {'All': { fr: 'Tout', ar: 'الكل' }, 'Discipline': { fr: 'Discipline', ar: 'الانضباط' }, 'Fitness': { fr: 'Forme physique', ar: 'اللياقة' }, 'Consistency': { fr: 'Régularité', ar: 'الاستمرارية' }, 'Confidence': { fr: 'Confiance', ar: 'الثقة' }, 'Productivity': { fr: 'Productivité', ar: 'الإنتاجية' }, 'Personal Growth': { fr: 'Développement personnel', ar: 'التطور الشخصي' }, 'Today’s featured card': { fr: 'Carte du jour', ar: 'بطاقة اليوم' }, 'Today\'s featured card': { fr: 'Carte du jour', ar: 'بطاقة اليوم' }, 'Show all cards': { fr: 'Afficher toutes les cartes', ar: 'عرض كل البطاقات' }, 'Show favorites': { fr: 'Afficher les favoris', ar: 'عرض المفضلة' }, 'No cards in this view.': { fr: 'Aucune carte dans cette vue.', ar: 'لا توجد بطاقات في هذا العرض.' }, 'Remove favorite': { fr: 'Retirer des favoris', ar: 'إزالة من المفضلة' }, 'Save favorite': { fr: 'Ajouter aux favoris', ar: 'إضافة إلى المفضلة' }, 'Previous': { fr: 'Précédente', ar: 'السابق' }, 'Next': { fr: 'Suivante', ar: 'التالي' }, 'Share': { fr: 'Partager', ar: 'مشاركة' }},
  {
    'Hello,': { fr: 'Bonjour,', ar: 'مرحبًا،' }, 'Daily progress:': { fr: 'Progrès du jour :', ar: 'تقدم اليوم:' }, 'Today’s habits ·': { fr: 'Habitudes du jour ·', ar: 'عادات اليوم ·' }, "Today's habits ·": { fr: 'Habitudes du jour ·', ar: 'عادات اليوم ·' }, 'Missions ·': { fr: 'Missions ·', ar: 'المهام ·' }, ' of ': { fr: ' sur ', ar: ' من ' }, ' objectives': { fr: ' objectifs', ar: ' أهداف' }, 'Habits': { fr: 'Habitudes', ar: 'العادات' }, 'Habits ': { fr: 'Habitudes ', ar: 'العادات ' }, ' Missions ': { fr: ' Missions ', ar: ' المهام ' }, ' today · ': { fr: ' aujourd’hui · ', ar: ' اليوم · ' }, ' this week · ': { fr: ' cette semaine · ', ar: ' هذا الأسبوع · ' }, 'Consistency streak:': { fr: 'Série de régularité :', ar: 'سلسلة الالتزام:' }, 'Latest:': { fr: 'Dernière séance :', ar: 'الأحدث:' }, 'Starting:': { fr: 'Au départ :', ar: 'وزن البداية:' }, 'Target:': { fr: 'Objectif :', ar: 'الهدف:' }, 'Change:': { fr: 'Évolution :', ar: 'التغير:' }, 'Latest in period:': { fr: 'Dernière mesure de la période :', ar: 'أحدث قياس في الفترة:' }, 'Progress toward target:': { fr: 'Progression vers l’objectif :', ar: 'التقدم نحو الهدف:' }, 'Today:': { fr: 'Aujourd’hui :', ar: 'اليوم:' }, 'active days out of': { fr: 'jours actifs sur', ar: 'أيام نشطة من أصل' }, 'habit targets': { fr: 'objectifs d’habitude', ar: 'أهداف العادات' }, 'weight entry': { fr: 'mesure de poids', ar: 'قياس وزن' }, ' · weight entry': { fr: ' · mesure de poids', ar: ' · قياس وزن' },
    'Health': { fr: 'Santé', ar: 'الصحة' }, 'Learning': { fr: 'Apprentissage', ar: 'التعلم' }, 'Mindfulness': { fr: 'Pleine conscience', ar: 'اليقظة الذهنية' }, 'daily': { fr: 'quotidien', ar: 'يومي' }, 'days': { fr: 'jours fixes', ar: 'أيام محددة' }, 'quota': { fr: 'objectif hebdomadaire', ar: 'هدف أسبوعي' }, 'weekly': { fr: 'hebdomadaire', ar: 'أسبوعي' }, 'manual': { fr: 'manuel', ar: 'يدوي' }, 'habits': { fr: 'habitudes', ar: 'عادات' }, 'workouts': { fr: 'séances', ar: 'تمارين' }, 'weight': { fr: 'poids', ar: 'وزن' }, 'Chest': { fr: 'Poitrine', ar: 'الصدر' }, 'Waist': { fr: 'Taille', ar: 'الخصر' }, 'Arms': { fr: 'Bras', ar: 'الذراعان' }, 'Legs': { fr: 'Jambes', ar: 'الساقان' }, 'in': { fr: 'po', ar: 'بوصة' }, 'Every day': { fr: 'Tous les jours', ar: 'كل يوم' }, 'No entries': { fr: 'Aucune mesure', ar: 'لا توجد قياسات' }, 'records': { fr: 'records', ar: 'سجلات' }, 'Latest in period': { fr: 'Dernière mesure de la période', ar: 'أحدث قياس في الفترة' },
    'Enter a workout name.': { fr: 'Saisissez le nom de la séance.', ar: 'أدخل اسم التمرين.' }, 'Use a valid date; completed workouts cannot be in the future.': { fr: 'Saisissez une date valide. Une séance terminée ne peut pas être future.', ar: 'أدخل تاريخًا صحيحًا. لا يمكن أن يكون التمرين المكتمل في المستقبل.' }, 'Duration must be 1–1440 minutes.': { fr: 'La durée doit être comprise entre 1 et 1 440 minutes.', ar: 'يجب أن تتراوح المدة بين دقيقة و1440 دقيقة.' }, 'A completed workout needs at least one exercise and set.': { fr: 'Une séance terminée doit comporter au moins un exercice et une série.', ar: 'يجب أن يتضمن التمرين المكتمل تمرينًا واحدًا ومجموعة واحدة على الأقل.' }, 'Choose an exercise and keep at least one set for every row.': { fr: 'Choisissez un exercice et gardez au moins une série sur chaque ligne.', ar: 'اختر تمرينًا واحتفظ بمجموعة واحدة على الأقل في كل صف.' }, 'Reps must be 0–1000.': { fr: 'Le nombre de répétitions doit être compris entre 0 et 1 000.', ar: 'يجب أن يكون عدد التكرارات بين 0 و1000.' }, 'Weight must be 0–1000 kg.': { fr: 'Le poids doit être compris entre 0 et 1 000 kg.', ar: 'يجب أن يتراوح الوزن بين 0 و1000 كغ.' }, 'Set duration must be 1–86400 seconds.': { fr: 'La durée de la série doit être comprise entre 1 et 86 400 secondes.', ar: 'يجب أن تتراوح مدة المجموعة بين ثانية واحدة و86400 ثانية.' }, 'Enter a valid date that is not in the future.': { fr: 'Saisissez une date valide qui n’est pas dans le futur.', ar: 'أدخل تاريخًا صحيحًا غير مستقبلي.' }, 'Enter a valid date that is not in the future and a measurement type.': { fr: 'Saisissez une date valide, non future, ainsi qu’un type de mensuration.', ar: 'أدخل تاريخًا صحيحًا غير مستقبلي وحدد نوع القياس.' }, 'Enter a value between 0 and 1000.': { fr: 'Saisissez une valeur comprise entre 0 et 1 000.', ar: 'أدخل قيمة بين 0 و1000.' }, 'Enter a title and target from 1 to 100.': { fr: 'Saisissez un titre et un objectif compris entre 1 et 100.', ar: 'أدخل عنوانًا وهدفًا بين 1 و100.' }, 'Enter a routine name.': { fr: 'Saisissez le nom du programme.', ar: 'أدخل اسم الروتين.' }, 'Enter a valid date of birth for someone aged 0–120.': { fr: 'Saisissez une date de naissance valide correspondant à un âge de 0 à 120 ans.', ar: 'أدخل تاريخ ميلاد صحيحًا لعمر بين 0 و120 عامًا.' }, 'Select at least one personal growth goal.': { fr: 'Sélectionnez au moins un objectif de développement personnel.', ar: 'اختر هدفًا واحدًا على الأقل للتطور الشخصي.' }, 'Check name, birth date, height and target weight.': { fr: 'Vérifiez le nom, la date de naissance, la taille et le poids cible.', ar: 'تحقق من الاسم وتاريخ الميلاد والطول والوزن المستهدف.' }, 'Notification permission was not granted.': { fr: 'L’autorisation de notification n’a pas été accordée.', ar: 'لم يتم منح إذن الإشعارات.' }, 'Use HH:MM in local time.': { fr: 'Utilisez le format HH:MM à l’heure locale.', ar: 'استخدم تنسيق ساعة:دقيقة بالتوقيت المحلي.' }, 'Reminder time must be HH:MM.': { fr: 'L’heure du rappel doit respecter le format HH:MM.', ar: 'يجب إدخال وقت التذكير بتنسيق ساعة:دقيقة.' }, 'Use weekday numbers 0 (Sunday) through 6 (Saturday), separated by commas.': { fr: 'Utilisez les numéros de jours de 0 (dimanche) à 6 (samedi), séparés par des virgules.', ar: 'استخدم أرقام أيام الأسبوع من 0 (الأحد) إلى 6 (السبت)، مفصولة بفواصل.' }, 'Enter a valid date and local time in HH:MM format.': { fr: 'Saisissez une date valide et une heure locale au format HH:MM.', ar: 'أدخل تاريخًا صحيحًا ووقتًا محليًا بتنسيق ساعة:دقيقة.' }, 'That local time does not exist on this date because of a time change.': { fr: 'Cette heure locale n’existe pas à cette date en raison du changement d’heure.', ar: 'هذا الوقت المحلي غير موجود في هذا التاريخ بسبب تغيير التوقيت.' },
    'Workout reminder': { fr: 'Rappel d’entraînement', ar: 'تذكير بالتمرين' }, 'Today is a fresh opportunity': { fr: 'Chaque jour offre une nouvelle occasion', ar: 'كل يوم فرصة جديدة' }, 'Make time for your training.': { fr: 'Prenez le temps de vous entraîner.', ar: 'خصص وقتًا لتمرينك.' }, 'Progress begins with the next action.': { fr: 'Le progrès commence par la prochaine action.', ar: 'يبدأ التقدم بالخطوة التالية.' }, 'One small step counts.': { fr: 'Chaque petit pas compte.', ar: 'كل خطوة صغيرة مهمة.' }, 'Time for ': { fr: 'C’est l’heure de ', ar: 'حان وقت ' }, 'You need to enter valid information.': { fr: 'Saisissez des informations valides.', ar: 'أدخل بيانات صحيحة.' },
  },
  {
    'Create routine': { fr: 'Créer un programme', ar: 'إنشاء روتين' }, 'Edit routine': { fr: 'Modifier le programme', ar: 'تعديل الروتين' }, 'Routine name': { fr: 'Nom du programme', ar: 'اسم الروتين' }, 'Remove': { fr: 'Supprimer', ar: 'إزالة' }, 'Save routine': { fr: 'Enregistrer le programme', ar: 'حفظ الروتين' }, 'Routine changes do not alter past workouts.': { fr: 'Les modifications du programme ne changent pas les séances déjà enregistrées.', ar: 'لا تؤثر تعديلات الروتين في التمارين السابقة.' }, 'Notes': { fr: 'Notes', ar: 'ملاحظات' }, 'Create mission': { fr: 'Créer une mission', ar: 'إنشاء مهمة' }, 'Save mission': { fr: 'Enregistrer la mission', ar: 'حفظ المهمة' }, 'Save weight': { fr: 'Enregistrer le poids', ar: 'حفظ الوزن' }, 'Save measurement': { fr: 'Enregistrer la mensuration', ar: 'حفظ القياس' }, 'Latest weight:': { fr: 'Dernier poids :', ar: 'أحدث وزن:' }, 'Weight history': { fr: 'Historique du poids', ar: 'سجل الوزن' }, 'Weight & measurements': { fr: 'Poids et mensurations', ar: 'الوزن والقياسات' }, 'Date (AAAA-MM-JJ)': { fr: 'Date (AAAA-MM-JJ)', ar: 'التاريخ (سنة-شهر-يوم)' }, 'Habits': { fr: 'Habitudes', ar: 'العادات' }, 'completed sessions ·': { fr: 'séances terminées ·', ar: 'تمارين مكتملة ·' }, 'training minutes · peak': { fr: 'minutes d’entraînement · maximum', ar: 'دقائق تدريب · أعلى عدد' }, ' in one week': { fr: ' en une semaine', ar: ' في أسبوع واحد' }, 'Sessions per week ·': { fr: 'Séances par semaine ·', ar: 'التمارين أسبوعيًا ·' }, ' scheduled habit targets completed · ': { fr: ' objectifs d’habitude prévus accomplis · ', ar: ' أهداف عادات مجدولة مكتملة · ' }, ' daily and weekly mission periods complete · ': { fr: ' périodes de mission quotidiennes et hebdomadaires terminées · ', ar: ' فترات مهام يومية وأسبوعية مكتملة · ' }, ' daily missions complete': { fr: ' missions quotidiennes terminées', ar: ' مهام يومية مكتملة' }, ' active days out of ': { fr: ' jours actifs sur ', ar: ' أيام نشطة من أصل ' }, ' habit targets · ': { fr: ' objectifs d’habitude · ', ar: ' أهداف عادات · ' }, ' workouts': { fr: ' séances', ar: ' تمارين' }, ' latest': { fr: ' dernière mesure', ar: ' الأحدث' },
    'A routine name is required.': { fr: 'Le nom du programme est obligatoire.', ar: 'اسم الروتين مطلوب.' }, '1–1000': { fr: '1–1 000', ar: '1–1000' }, 'Reps must be 1–1000.': { fr: 'Le nombre de répétitions doit être compris entre 1 et 1 000.', ar: 'يجب أن يكون عدد التكرارات بين 1 و1000.' }, 'Please enter valid values in all required fields.': { fr: 'Saisissez des valeurs valides dans tous les champs obligatoires.', ar: 'أدخل قيمًا صحيحة في جميع الحقول المطلوبة.' }, 'Enter a valid weight between 20 and 500 kg.': { fr: 'Saisissez un poids valide entre 20 et 500 kg.', ar: 'أدخل وزنًا صحيحًا بين 20 و500 كغ.' }, 'Enter a routine name.': { fr: 'Saisissez le nom du programme.', ar: 'أدخل اسم الروتين.' },
    'Chest': { fr: 'Poitrine', ar: 'الصدر' }, 'Waist': { fr: 'Taille', ar: 'الخصر' }, 'Arms': { fr: 'Bras', ar: 'الذراعان' }, 'Legs': { fr: 'Jambes', ar: 'الساقان' }, 'Every day': { fr: 'Tous les jours', ar: 'كل يوم' }, 'Last 7 days': { fr: '7 derniers jours', ar: 'آخر 7 أيام' }, 'Last 30 days': { fr: '30 derniers jours', ar: 'آخر 30 يومًا' }, 'Last 90 days': { fr: '90 derniers jours', ar: 'آخر 90 يومًا' }, 'No entries': { fr: 'Aucune mesure', ar: 'لا توجد قياسات' }, 'Workout reminder': { fr: 'Rappel d’entraînement', ar: 'تذكير بالتمرين' }, 'One small step counts.': { fr: 'Chaque petit pas compte.', ar: 'كل خطوة صغيرة مهمة.' }},
  {
    'No body measurements yet.': { fr: 'Aucune mensuration pour le moment.', ar: 'لا توجد قياسات للجسم بعد.' }, 'Bench Press': { fr: 'Développé couché', ar: 'ضغط الصدر' }, 'Squat': { fr: 'Squat', ar: 'القرفصاء' }, 'Deadlift': { fr: 'Soulevé de terre', ar: 'الرفعة المميتة' }, 'Shoulder Press': { fr: 'Développé épaules', ar: 'ضغط الكتف' }, 'Biceps Curl': { fr: 'Curl biceps', ar: 'ثني العضلة ذات الرأسين' }, 'Pull-Up': { fr: 'Traction', ar: 'العقلة' }, 'Lat Pulldown': { fr: 'Tirage vertical', ar: 'السحب العلوي' }, 'Leg Press': { fr: 'Presse à jambes', ar: 'ضغط الأرجل' }, 'Plank': { fr: 'Gainage', ar: 'تمرين البلانك' }, 'Running': { fr: 'Course à pied', ar: 'الجري' }, 'kg best load': { fr: 'kg, charge maximale', ar: 'كغ، أفضل وزن' }, ' sec': { fr: ' s', ar: ' ث' }, ' reps': { fr: ' répétitions', ar: ' تكرارات' }, 'Time for ': { fr: 'C’est l’heure de ', ar: 'حان وقت ' }, 'Weight history and chart': { fr: 'Historique et graphique du poids', ar: 'سجل الوزن والرسم البياني' }, 'weight history chart': { fr: 'graphique de l’historique du poids', ar: 'رسم بياني لسجل الوزن' }, 'Session history': { fr: 'Historique des séances', ar: 'سجل التمارين' }, 'Personal Growth': { fr: 'Développement personnel', ar: 'التطور الشخصي' }, 'Recent completion:': { fr: 'Réalisations récentes :', ar: 'الإنجازات الأخيرة:' }, 'No completed days in the last 7 days': { fr: 'Aucune journée terminée sur les 7 derniers jours', ar: 'لا توجد أيام مكتملة خلال آخر 7 أيام' }, 'Create a manual or activity-based mission.': { fr: 'Créez une mission manuelle ou liée à une activité.', ar: 'أنشئ مهمة يدوية أو مرتبطة بنشاط.' }, 'One small step counts.': { fr: 'Chaque petit pas compte.', ar: 'كل خطوة صغيرة مهمة.' },
  }
);

Object.assign(phrases, {
  'Account deletion in progress': { fr: 'Suppression du compte en cours', ar: 'حذف الحساب جارٍ' },
  'Checking account deletion': { fr: 'Vérification de la suppression du compte', ar: 'جارٍ التحقق من حذف الحساب' },
  'Cloud deletion is complete. Finishing cleanup on this device.': { fr: 'La suppression dans le cloud est terminée. Nettoyage de cet appareil en cours.', ar: 'اكتمل الحذف السحابي. جارٍ إتمام التنظيف على هذا الجهاز.' },
  'A temporary provider issue delayed deletion. The server will retry automatically. Your account remains blocked during deletion.': { fr: 'Un problème temporaire du fournisseur retarde la suppression. Le serveur réessaiera automatiquement. Votre compte reste bloqué pendant la suppression.', ar: 'أخّرت مشكلة مؤقتة لدى مزود الخدمة الحذف. سيعيد الخادم المحاولة تلقائيًا. يظل حسابك محظورًا أثناء الحذف.' },
  'Deletion is pending and needs assistance. Your account remains blocked; this does not mean deletion succeeded. Contact privacy@cubyfit.app.': { fr: 'La suppression est en attente et nécessite de l’aide. Votre compte reste bloqué ; cela ne signifie pas que la suppression a réussi. Contactez privacy@cubyfit.app.', ar: 'الحذف معلّق ويتطلب المساعدة. يظل حسابك محظورًا؛ وهذا لا يعني نجاح الحذف. تواصل مع privacy@cubyfit.app.' },
  'Cloud data was removed. Waiting for subscription provider confirmation.': { fr: 'Les données cloud ont été supprimées. En attente de confirmation du fournisseur d’abonnement.', ar: 'حُذفت بيانات السحابة. بانتظار تأكيد مزود الاشتراك.' },
  'Subscription provider confirmed removal. Removing sign-in identity.': { fr: 'Le fournisseur d’abonnement a confirmé la suppression. Suppression de l’identité de connexion.', ar: 'أكد مزود الاشتراك الحذف. جارٍ حذف هوية تسجيل الدخول.' },
  'Removing account data from the cloud.': { fr: 'Suppression des données du compte dans le cloud.', ar: 'جارٍ حذف بيانات الحساب من السحابة.' },
  'Deletion status is unknown for this receipt. Cloud deletion is not verified, and local account data has been kept. You can return to sign in or contact privacy@cubyfit.app.': { fr: 'Le statut de suppression est inconnu pour ce reçu. La suppression cloud n’est pas vérifiée et les données locales du compte ont été conservées. Vous pouvez revenir à la connexion ou contacter privacy@cubyfit.app.', ar: 'حالة الحذف غير معروفة لهذا الإيصال. لم يتم التحقق من الحذف السحابي، وتم الاحتفاظ ببيانات الحساب المحلية. يمكنك العودة لتسجيل الدخول أو التواصل مع privacy@cubyfit.app.' },
  'A deletion receipt is saved on this device. You may sign in to another account; this does not confirm cloud deletion.': { fr: 'Un reçu de suppression est enregistré sur cet appareil. Vous pouvez vous connecter à un autre compte ; cela ne confirme pas la suppression cloud.', ar: 'إيصال الحذف محفوظ على هذا الجهاز. يمكنك تسجيل الدخول إلى حساب آخر؛ وهذا لا يؤكد الحذف السحابي.' },
  'Continue to sign in': { fr: 'Continuer vers la connexion', ar: 'المتابعة إلى تسجيل الدخول' },
  'Contact privacy support: privacy@cubyfit.app': { fr: 'Contacter le support confidentialité : privacy@cubyfit.app', ar: 'تواصل مع دعم الخصوصية: privacy@cubyfit.app' },
  'Checking deletion status. Keep this device connected; the server continues processing if you close the app.': { fr: 'Vérification du statut de suppression. Gardez cet appareil connecté ; le serveur continue le traitement si vous fermez l’application.', ar: 'جارٍ التحقق من حالة الحذف. أبقِ الجهاز متصلًا؛ يواصل الخادم المعالجة إذا أغلقت التطبيق.' },
  'The saved receipt is not associated with a known deletion. Cloud deletion is not verified, and local account data has not been removed.': { fr: 'Le reçu enregistré ne correspond à aucune suppression connue. La suppression cloud n’est pas vérifiée et les données locales du compte n’ont pas été supprimées.', ar: 'لا يرتبط الإيصال المحفوظ بحذف معروف. لم يتم التحقق من الحذف السحابي ولم تُحذف بيانات الحساب المحلية.' },
  'Elapsed time': { fr: 'Temps écoulé', ar: 'الوقت المنقضي' },
  'Timer uses time since this session was opened.': { fr: 'Le chronomètre commence à l’ouverture de cette séance.', ar: 'يبدأ المؤقت عند فتح هذه الجلسة.' },
  'Use timer': { fr: 'Utiliser le chronomètre', ar: 'استخدام المؤقت' },
  'Completed sets:': { fr: 'Séries terminées :', ar: 'المجموعات المكتملة:' },
  'Only completed sets count toward workout statistics and records.': { fr: 'Seules les séries terminées comptent dans les statistiques et les records.', ar: 'تُحتسب المجموعات المكتملة فقط في الإحصاءات والأرقام الشخصية.' },
  'A completed workout needs at least one completed set.': { fr: 'Une séance terminée doit comporter au moins une série terminée.', ar: 'يجب أن تتضمن الجلسة المكتملة مجموعة مكتملة واحدة على الأقل.' },
  'Remove set?': { fr: 'Supprimer cette série ?', ar: 'حذف هذه المجموعة؟' },
  'Remove exercise?': { fr: 'Supprimer cet exercice ?', ar: 'حذف هذا التمرين؟' },
  'Exercise': { fr: 'Exercice', ar: 'تمرين' },
  'Discard changes': { fr: 'Abandonner les modifications', ar: 'تجاهل التغييرات' },
  'Discard workout changes?': { fr: 'Abandonner les modifications de cette séance ?', ar: 'تجاهل تغييرات هذا التمرين؟' },
  'Discard': { fr: 'Abandonner', ar: 'تجاهل' },
  'Workout not found.': { fr: 'Séance introuvable.', ar: 'تعذر العثور على التمرين.' },
  'Routine not found.': { fr: 'Programme introuvable.', ar: 'تعذر العثور على الروتين.' },
  'Session details': { fr: 'Détails de la séance', ar: 'تفاصيل الجلسة' },
  'Hide session details': { fr: 'Masquer les détails', ar: 'إخفاء التفاصيل' },
  'Good morning,': { fr: 'Bonjour,', ar: 'صباح الخير،' },
  'Good afternoon,': { fr: 'Bonjour,', ar: 'طاب نهارك،' },
  'Good evening,': { fr: 'Bonsoir,', ar: 'مساء الخير،' },
  'friend': { fr: 'ami', ar: 'صديقي' },
  'Day streak': { fr: 'Jours de suite', ar: 'أيام متتالية' },
  'day streak': { fr: 'jours de suite', ar: 'أيام متتالية' },
  'Today is complete': { fr: 'Journée accomplie', ar: 'اكتملت مهام اليوم' },
  'Finish today to extend it': { fr: 'Terminez la journée pour la prolonger', ar: 'أكمل مهام اليوم لتواصل السلسلة' },
  'Featured workout': { fr: 'Séance du jour', ar: 'التمرين المقترح' },
  'Open your saved session': { fr: 'Ouvrir la séance enregistrée', ar: 'افتح التمرين المحفوظ' },
  'Ready when you are': { fr: 'Prêt à commencer', ar: 'ابدأ عندما تكون مستعدًا' },
  'Build your next session': { fr: 'Préparez votre prochaine séance', ar: 'أنشئ تمرينك القادم' },
  'View log': { fr: 'Voir le journal', ar: 'عرض السجل' },
  'Start workout': { fr: 'Commencer la séance', ar: 'ابدأ التمرين' },
  "Today's missions": { fr: 'Missions du jour', ar: 'مهام اليوم' },
  'See all': { fr: 'Tout voir', ar: 'عرض الكل' },
  'Done': { fr: 'Terminée', ar: 'مكتملة' },
  'Saved routines': { fr: 'Programmes enregistrés', ar: 'الروتينات المحفوظة' },
  'Recent workouts': { fr: 'Séances récentes', ar: 'التمارين الأخيرة' },
  'sessions this week': { fr: 'séances cette semaine', ar: 'تمارين هذا الأسبوع' },
  'Habit completion': { fr: 'Habitudes accomplies', ar: 'إنجاز العادات' },
  'Weight change in selected period': { fr: 'Évolution du poids sur la période', ar: 'تغير الوزن خلال الفترة' },
  'Add two weight entries to see your change': { fr: 'Ajoutez deux mesures pour voir l’évolution', ar: 'أضف قياسين للوزن لعرض التغير' },
  'Completed today': { fr: 'Terminées aujourd’hui', ar: 'المكتملة اليوم' },
  'Create your first mission': { fr: 'Créez votre première mission', ar: 'أنشئ مهمتك الأولى' },
  'remaining': { fr: 'restantes', ar: 'متبقية' },
  'Day locked in': { fr: 'Journée accomplie', ar: 'اكتمل اليوم' },
  'Every mission is done.': { fr: 'Toutes les missions sont terminées.', ar: 'اكتملت جميع المهام.' },
  'Tap the circle to complete or undo': { fr: 'Touchez le cercle pour valider ou annuler', ar: 'اضغط الدائرة للإكمال أو التراجع' },
  'Finish': { fr: 'Terminer', ar: 'إنهاء' },
  'Use timer for duration': { fr: 'Utiliser la durée du chronomètre', ar: 'استخدم مدة المؤقت' },
  'Edit profile': { fr: 'Modifier le profil', ar: 'تعديل الملف الشخصي' },
  'Set notes': { fr: 'Notes de la série', ar: 'ملاحظات المجموعة' },
  'SET': { fr: 'SÉRIE', ar: 'مجموعة' },
  'SECONDS': { fr: 'SECONDES', ar: 'ثوانٍ' },
  'REPS': { fr: 'RÉP.', ar: 'تكرارات' },
  'KG': { fr: 'KG', ar: 'كغ' },
});
Object.assign(phrases, {
  'Nutrition': { fr: 'Nutrition', ar: 'التغذية' },
  'TODAY': { fr: 'AUJOURD’HUI', ar: 'اليوم' }, 'WEEK': { fr: 'SEMAINE', ar: 'الأسبوع' },
  'KCAL LEFT': { fr: 'KCAL RESTANTES', ar: 'سعرة متبقية' }, 'KCAL OVER': { fr: 'KCAL EN PLUS', ar: 'سعرة زائدة' }, 'KCAL CONSUMED': { fr: 'KCAL CONSOMMÉES', ar: 'سعرة مستهلكة' },
  'CONSUMED': { fr: 'CONSOMMÉ', ar: 'المستهلك' }, 'TARGET': { fr: 'OBJECTIF', ar: 'الهدف' },
  'Protein': { fr: 'Protéines', ar: 'بروتين' }, 'Carbs': { fr: 'Glucides', ar: 'كربوهيدرات' }, 'Fat': { fr: 'Lipides', ar: 'دهون' },
  'Breakfast': { fr: 'Petit-déjeuner', ar: 'الفطور' }, 'Lunch': { fr: 'Déjeuner', ar: 'الغداء' }, 'Dinner': { fr: 'Dîner', ar: 'العشاء' }, 'Snacks': { fr: 'Collations', ar: 'وجبات خفيفة' },
  'Add food': { fr: 'Ajouter un aliment', ar: 'أضف طعاماً' }, 'Set a target': { fr: 'Définir un objectif', ar: 'حدد هدفاً' },
  'Nutrition settings': { fr: 'Paramètres nutrition', ar: 'إعدادات التغذية' },
});
// Motivation cards
Object.assign(phrases, {
  'DISCOVER': { fr: 'DÉCOUVRIR', ar: 'اكتشف' }, 'SAVED': { fr: 'ENREGISTRÉES', ar: 'المحفوظة' },
  'SWIPE THE CARD OR USE THE ARROWS': { fr: 'GLISSEZ LA CARTE OU UTILISEZ LES FLÈCHES', ar: 'اسحب البطاقة أو استخدم الأسهم' },
  'Previous card': { fr: 'Carte précédente', ar: 'البطاقة السابقة' }, 'Next card': { fr: 'Carte suivante', ar: 'البطاقة التالية' },
  'Share card': { fr: 'Partager la carte', ar: 'مشاركة البطاقة' }, 'Save card': { fr: 'Enregistrer la carte', ar: 'حفظ البطاقة' }, 'Remove from saved': { fr: 'Retirer des enregistrées', ar: 'إزالة من المحفوظة' },
  'Nothing saved yet': { fr: 'Rien d’enregistré', ar: 'لا شيء محفوظ بعد' },
  'Tap the heart on any card to keep it here. Saved cards stay with you, even after the day ends.': { fr: 'Touchez le cœur d’une carte pour la garder ici. Elle reste disponible, même après la fin de la journée.', ar: 'اضغط على القلب في أي بطاقة لحفظها هنا. تبقى البطاقات المحفوظة معك حتى بعد انتهاء اليوم.' },
  'Browse cards': { fr: 'Parcourir les cartes', ar: 'تصفح البطاقات' },
  'Back to saved cards': { fr: 'Retour aux cartes enregistrées', ar: 'العودة إلى المحفوظة' }, 'Close card': { fr: 'Fermer la carte', ar: 'إغلاق البطاقة' },
  'Removed from Saved. Tap the heart to keep it.': { fr: 'Retirée des enregistrées. Touchez le cœur pour la garder.', ar: 'أزيلت من المحفوظة. اضغط على القلب للاحتفاظ بها.' },
  'That’s today’s deck': { fr: 'C’est tout pour aujourd’hui', ar: 'هذه بطاقات اليوم' },
  'New cards arrive tomorrow.': { fr: 'De nouvelles cartes arrivent demain.', ar: 'بطاقات جديدة تصل غدًا.' },
  'Cubyfit Pro unlocks 10 cards a day.': { fr: 'Cubyfit Pro débloque 10 cartes par jour.', ar: 'يتيح Cubyfit Pro عشر بطاقات يوميًا.' },
  'Unlock 10 cards a day': { fr: 'Débloquer 10 cartes par jour', ar: 'افتح 10 بطاقات يوميًا' },
  'No card from this category today.': { fr: 'Aucune carte de cette catégorie aujourd’hui.', ar: 'لا توجد بطاقة من هذه الفئة اليوم.' },
  'Your daily cards are chosen from every category. Try All, or come back tomorrow.': { fr: 'Vos cartes du jour viennent de toutes les catégories. Essayez Tout, ou revenez demain.', ar: 'تُختار بطاقاتك اليومية من كل الفئات. جرّب الكل أو عد غدًا.' },
  'Show all': { fr: 'Tout afficher', ar: 'عرض الكل' },
  'Today’s motivation cards. Swipe or use the arrow buttons.': { fr: 'Cartes de motivation du jour. Glissez ou utilisez les flèches.', ar: 'بطاقات التحفيز لليوم. اسحب أو استخدم الأسهم.' },
  'Sharing as text — image sharing needs the next Cubyfit Dev build.': { fr: 'Partage en texte — le partage d’image nécessite la prochaine version Cubyfit Dev.', ar: 'المشاركة كنص — مشاركة الصورة تتطلب إصدار Cubyfit Dev التالي.' },
});
Object.assign(phrases, {
  'Overall progress': { fr: 'Progrès global', ar: 'التقدم العام' },
  'Training': { fr: 'Entraînement', ar: 'التمارين' },
  'Rest timer': { fr: 'Minuteur de repos', ar: 'مؤقت الراحة' },
  'Between sets': { fr: 'Entre les séries', ar: 'بين المجموعات' },
  'No record': { fr: 'Aucune donnée', ar: 'لا توجد بيانات' },
  'No target': { fr: 'Sans objectif', ar: 'بلا هدف' },
  'None due': { fr: 'Aucune prévue', ar: 'لا عادات مجدولة' },
  'Upcoming': { fr: 'À venir', ar: 'قادم' },
  'Year calendar': { fr: 'Calendrier annuel', ar: 'التقويم السنوي' },
  'Month calendar': { fr: 'Calendrier mensuel', ar: 'التقويم الشهري' },
  'Year calendar, Cubyfit Pro': { fr: 'Calendrier annuel, Cubyfit Pro', ar: 'التقويم السنوي، Cubyfit Pro' },
  'overall progress': { fr: 'de progrès global', ar: 'من التقدم العام' },
  'upcoming': { fr: 'à venir', ar: 'قادم' },
  'no record': { fr: 'aucune donnée', ar: 'لا توجد بيانات' },
  'average': { fr: 'moyenne', ar: 'المتوسط' },
});
let activeLanguage: Language = 'en';
export const setActiveLanguage = (language: Language) => { activeLanguage = language; };
export const getActiveLanguage = () => activeLanguage;
export function localize(text: string, language = activeLanguage): string {
  if (language === 'en') return formatDatesAndNumbers(text, language);
  const exact = phrases[text.trim()]?.[language];
  if (exact) return formatDatesAndNumbers(exact, language);
  let result = text;
  if (result === 'Weekly challenges') result = language === 'fr' ? 'Défis hebdomadaires' : 'التحديات الأسبوعية';
  if (result === 'Review your details') result = language === 'fr' ? 'Vérifiez vos informations' : 'راجع معلوماتك';
  const onboardingStep = result.match(/^Step (\d+) of (\d+)$/);
  if (onboardingStep) result = language === 'fr' ? `Étape ${onboardingStep[1]} sur ${onboardingStep[2]}` : `الخطوة ${onboardingStep[1]} من ${onboardingStep[2]}`;
  const dailyProgress = result.match(/^Daily progress: (\d+)\/(\d+) objectives · (\d+)%$/);
  if (dailyProgress) result = language === 'fr'
    ? `Progrès du jour : ${dailyProgress[1]}/${dailyProgress[2]} objectifs · ${dailyProgress[3]}%`
    : `تقدم اليوم: ${dailyProgress[1]}/${dailyProgress[2]} أهداف · ${dailyProgress[3]}٪`;
  const habitsProgress = result.match(/^Today's habits · (\d+)%$/);
  if (habitsProgress) result = language === 'fr'
    ? `Habitudes du jour · ${habitsProgress[1]}%`
    : `عادات اليوم · ${habitsProgress[1]}٪`;
  if (result === 'No objectives scheduled today.') result = language === 'fr'
    ? 'Aucun objectif prévu aujourd’hui.'
    : 'لا توجد أهداف مجدولة اليوم.';
  const leftToday = result.match(/^(\d+) left today\. Keep going\.$/);
  if (leftToday) result = language === 'fr' ? `Encore ${leftToday[1]} objectifs aujourd’hui. Continuez.` : `تبقى ${leftToday[1]} من أهداف اليوم. واصل.`;
  const remainingCount = result.match(/^(\d+) remaining$/);
  if (remainingCount) result = language === 'fr' ? `${remainingCount[1]} restantes` : `${remainingCount[1]} متبقية`;
  if (result === 'No fixed-schedule habits today.') result = language === 'fr'
    ? 'Aucune habitude à fréquence fixe aujourd’hui.'
    : 'لا توجد عادات ذات جدول ثابت اليوم.';
  const bestStreak = result.match(/^Best fixed-habit streak: (\d+) scheduled occurrences$/);
  if (bestStreak) result = language === 'fr'
    ? `Meilleure série d’habitude à fréquence fixe : ${bestStreak[1]} occurrences planifiées`
    : `أفضل سلسلة للعادات ذات الجدول الثابت: ${bestStreak[1]} مرات مجدولة`;
  const fixedStreaks = result.match(/^Fixed-habit streaks: (\d+) current · (\d+) longest scheduled occurrences$/);
  if (fixedStreaks) result = language === 'fr'
    ? `Habitudes à fréquence fixe — meilleure série actuelle : ${fixedStreaks[1]} occurrences planifiées · record : ${fixedStreaks[2]}`
    : `العادات ذات الجدول الثابت — أفضل سلسلة حالية: ${fixedStreaks[1]} مرات مجدولة · الأطول: ${fixedStreaks[2]}`;
  const quotaStreaks = result.match(/^Weekly quota streaks: (\d+) current · (\d+) longest weeks$/);
  if (quotaStreaks) result = language === 'fr'
    ? `Habitudes à quota hebdomadaire — meilleure série actuelle : ${quotaStreaks[1]} semaines · record : ${quotaStreaks[2]} semaines`
    : `عادات الحصة الأسبوعية — أفضل سلسلة حالية: ${quotaStreaks[1]} أسابيع · الأطول: ${quotaStreaks[2]} أسابيع`;
  const habitHistoryStreak = result.match(/^(Current|Longest) streak: (\d+) (weeks|scheduled occurrences)$/);
  if (habitHistoryStreak) {
    const current = habitHistoryStreak[1] === 'Current';
    const count = habitHistoryStreak[2];
    const unit = habitHistoryStreak[3] === 'weeks' ? 'weeks' : 'occurrences';
    result = language === 'fr'
      ? `${current ? 'Série actuelle' : 'Plus longue série'} : ${count} ${unit === 'weeks' ? 'semaines' : 'occurrences planifiées'}`
      : `${current ? 'السلسلة الحالية' : 'أطول سلسلة'}: ${count} ${unit === 'weeks' ? 'أسابيع' : 'مرات مجدولة'}`;
  }
  if (result === 'Counts fixed-schedule habits and active daily missions once each. Weekly quota habits appear in the habits summary; workouts affect progress through missions.') result = language === 'fr'
    ? 'Le calcul compte une fois les habitudes à fréquence fixe et les missions quotidiennes actives. Les habitudes à quota hebdomadaire figurent dans le résumé des habitudes ; les séances contribuent aux missions.'
    : 'يحتسب التقدم العادات ذات الجدول الثابت والمهام اليومية النشطة مرة واحدة. تظهر عادات الحصة الأسبوعية في ملخص العادات، وتؤثر التمارين في التقدم عبر المهام.';
  const greeting = result.match(/^Hello,\s*(.+)$/);
  if (greeting) result = `${language === 'fr' ? 'Bonjour' : 'مرحبًا'}, ${greeting[1]}`;
  const edit = result.match(/^Edit\s+(.+)$/);
  if (edit) result = `${language === 'fr' ? 'Modifier' : 'تعديل'} ${edit[1]}`;
  const create = result.match(/^Create\s+(.+)$/);
  if (create) result = `${language === 'fr' ? 'Créer' : 'إنشاء'} ${create[1]}`;
  const add = result.match(/^Add\s+(.+)$/);
  if (add) result = `${language === 'fr' ? 'Ajouter' : 'إضافة'} ${add[1]}`;
  const reminder = result.match(/^Time for (.+)$/);
  if (reminder) result = `${language === 'fr' ? 'C’est l’heure de' : 'حان وقت'} ${reminder[1]}`;
  const exercise = result.match(/^Exercise (\d+)$/);
  if (exercise) result = `${language === 'fr' ? 'Exercice' : 'تمرين'} ${exercise[1]}`;
  const set = result.match(/^Set (\d+)$/);
  if (set) result = `${language === 'fr' ? 'Série' : 'مجموعة'} ${set[1]}`;
  const needsReps = result.match(/^(.+) needs reps\.$/);
  if (needsReps) result = language === 'fr' ? `${needsReps[1]} nécessite un nombre de répétitions.` : `${needsReps[1]} يتطلب إدخال عدد التكرارات.`;
  const needsDuration = result.match(/^(.+) needs a duration\.$/);
  if (needsDuration) result = language === 'fr' ? `${needsDuration[1]} nécessite une durée.` : `${needsDuration[1]} يتطلب إدخال مدة.`;
  const replacements: [string, string, string][] = [
    ['Done', 'Terminée', 'مكتملة'],
    [' · ', ' · ', ' · '], ['Completed today', 'Terminée aujourd’hui', 'مكتمل اليوم'], ['Latest:', 'Dernière séance :', 'الأحدث:'], ['Starting:', 'Au départ :', 'وزن البداية:'], ['Target:', 'Objectif :', 'الهدف:'], ['Change:', 'Évolution :', 'التغير:'], ['Habits', 'Habitudes', 'العادات'], ['Missions', 'Missions', 'المهام'], ['Workout', 'Séance', 'التمرين'], ['Weight', 'Poids', 'الوزن'], ['Today', 'Aujourd’hui', 'اليوم'], ['today', 'aujourd’hui', 'اليوم'], ['this week', 'cette semaine', 'هذا الأسبوع'], ['this month', 'ce mois-ci', 'هذا الشهر'], ['Current streak', 'Série actuelle', 'السلسلة الحالية'], ['Longest', 'Record', 'الأطول'], ['Completed', 'Terminé', 'مكتمل'], ['In progress', 'En cours', 'قيد التنفيذ'], ['No entries', 'Aucune mesure', 'لا توجد قياسات'], ['completed sessions', 'séances terminées', 'تمارين مكتملة'], ['training minutes', 'minutes d’entraînement', 'دقائق تدريب'], ['peak', 'maximum', 'أعلى عدد'], ['active days out of', 'jours actifs sur', 'أيام نشطة من أصل'], ['habit targets', 'objectifs d’habitude', 'أهداف العادات'], ['weight entry', 'mesure de poids', 'قياس وزن'], ['Create habit', 'Créer une habitude', 'إنشاء عادة'], ['All habits', 'Toutes les habitudes', 'كل العادات'], ['streak', 'série', 'سلسلة'], ['Beginner', 'Débutant', 'مبتدئ'], ['Intermediate', 'Intermédiaire', 'متوسط'], ['Advanced', 'Avancé', 'متقدم'], ['daily', 'quotidien', 'يومي'], ['weekly', 'hebdomadaire', 'أسبوعي'], ['manual', 'manuel', 'يدوي'], ['workouts', 'séances', 'تمارين'], ['habits', 'habitudes', 'عادات'], ['weight', 'poids', 'وزن'], [' sec', ' s', ' ث'], [' kg', ' kg', ' كغ'], [' min', ' min', ' د'],
  ];
  for (const [source, fr, ar] of replacements) result = result.replaceAll(source, language === 'fr' ? fr : ar);
  return formatDatesAndNumbers(result, language);
}

function formatDatesAndNumbers(text: string, language: Language) {
  const locale = language === 'fr' ? 'fr-FR' : language === 'ar' ? 'ar-u-nu-arab' : 'en-US';
  let value = text.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_, year: string, month: string, day: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(Number(year), Number(month) - 1, Number(day), 12)),
  );
  if (language !== 'en') value = value.replace(/\d+(?:\.\d+)?/g, number => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(Number(number)));
  return value;
}

// Welcome / sign-in / onboarding redesign. Anything not listed falls back to English.
Object.assign(phrases, {
  'Grow a little,\nevery day': { fr: 'Progressez un peu,\nchaque jour', ar: 'تقدّم قليلًا،\nكل يوم' },
  'Habits, training and progress that adapt to your goals.': { fr: 'Des habitudes, des entraînements et des progrès adaptés à vos objectifs.', ar: 'عادات وتمارين وتقدّم يتكيّف مع أهدافك.' },
  'Sign up': { fr: 'Créer un compte', ar: 'إنشاء حساب' },
  'Log in': { fr: 'Se connecter', ar: 'تسجيل الدخول' },
  'Create your free account in about a minute.': { fr: 'Créez votre compte gratuit en une minute environ.', ar: 'أنشئ حسابك المجاني في دقيقة تقريبًا.' },
  'Welcome back. Log in the way you signed up.': { fr: 'Bon retour. Connectez-vous comme lors de votre inscription.', ar: 'مرحبًا بعودتك. سجّل الدخول بالطريقة التي أنشأت بها حسابك.' },
  'Continue with Google': { fr: 'Continuer avec Google', ar: 'المتابعة باستخدام Google' },
  'Continue with Apple': { fr: 'Continuer avec Apple', ar: 'المتابعة باستخدام Apple' },
  'OR': { fr: 'OU', ar: 'أو' },
  'Sign up with email': { fr: 'S’inscrire par e-mail', ar: 'إنشاء حساب بالبريد' },
  'Log in with email': { fr: 'Se connecter par e-mail', ar: 'تسجيل الدخول بالبريد' },
  'I agree to the': { fr: 'J’accepte les', ar: 'أوافق على' },
  'Terms of Use': { fr: 'Conditions d’utilisation', ar: 'شروط الاستخدام' },
  'and acknowledge the': { fr: 'et je prends connaissance de la', ar: 'وأقرّ بسياسة' },
  'Privacy Policy': { fr: 'Politique de confidentialité', ar: 'الخصوصية' },
  'Cubyfit is for adults aged 18 and older.': { fr: 'Cubyfit est réservé aux adultes de 18 ans et plus.', ar: 'تطبيق Cubyfit مخصص للبالغين من عمر 18 عامًا فما فوق.' },
  'Language': { fr: 'Langue', ar: 'اللغة' },
  'Select language': { fr: 'Choisir la langue', ar: 'اختر اللغة' },
  'Complete your account': { fr: 'Finalisez votre compte', ar: 'أكمل حسابك' },
  'One more step before your fitness profile.': { fr: 'Encore une étape avant votre profil sportif.', ar: 'خطوة واحدة قبل ملفك الرياضي.' },
  'Email verified': { fr: 'E-mail vérifié', ar: 'تم التحقق من البريد' },
  'First name': { fr: 'Prénom', ar: 'الاسم الأول' },
  'Last name': { fr: 'Nom', ar: 'اسم العائلة' },
  'Start registration again': { fr: 'Recommencer l’inscription', ar: 'ابدأ التسجيل من جديد' },
  'Guest data': { fr: 'Données invité', ar: 'بيانات الضيف' },
  'History from before sign-in stays on this device.': { fr: 'L’historique d’avant la connexion reste sur cet appareil.', ar: 'يبقى السجل السابق لتسجيل الدخول على هذا الجهاز.' },
  'Restore or manage': { fr: 'Restaurer ou gérer', ar: 'استعادة أو إدارة' },
  'You must be 18 or older to use Cubyfit.': { fr: 'Vous devez avoir 18 ans ou plus pour utiliser Cubyfit.', ar: 'يجب أن يكون عمرك 18 عامًا أو أكثر لاستخدام Cubyfit.' },
  "Let's get to know you": { fr: 'Faisons connaissance', ar: 'لنتعرّف عليك' },
  'About you': { fr: 'À propos de vous', ar: 'عنك' },
  'Body': { fr: 'Corps', ar: 'الجسم' },
  'Goals': { fr: 'Objectifs', ar: 'الأهداف' },
  'Name': { fr: 'Nom', ar: 'الاسم' },
  'Birthday': { fr: 'Date de naissance', ar: 'تاريخ الميلاد' },
  'Height': { fr: 'Taille', ar: 'الطول' },
  'Weight': { fr: 'Poids', ar: 'الوزن' },
  'Target': { fr: 'Objectif', ar: 'الهدف' },
  'Not set': { fr: 'Non défini', ar: 'غير محدد' },
  'Check everything looks right, then let’s begin.': { fr: 'Vérifiez que tout est correct, puis commençons.', ar: 'تأكد من صحة كل شيء ثم لنبدأ.' },
  'Advertising choices are separate and can be changed later in Settings.': { fr: 'Les choix publicitaires sont distincts et modifiables plus tard dans les réglages.', ar: 'خيارات الإعلانات منفصلة ويمكن تغييرها لاحقًا من الإعدادات.' },
  'You can edit all of this later in Profile.': { fr: 'Vous pourrez tout modifier plus tard dans Profil.', ar: 'يمكنك تعديل كل هذا لاحقًا من الملف الشخصي.' },
  "Let's Begin": { fr: 'Commençons', ar: 'لنبدأ' },
  'This week': { fr: 'Cette semaine', ar: 'هذا الأسبوع' },
  'Sex': { fr: 'Sexe', ar: 'الجنس' },
  'Male': { fr: 'Homme', ar: 'ذكر' },
  'Female': { fr: 'Femme', ar: 'أنثى' },
  'Used for calorie estimates.': { fr: 'Utilisé pour estimer les calories.', ar: 'يُستخدم لتقدير السعرات الحرارية.' },
  'Target weight (kg)': { fr: 'Poids cible (kg)', ar: 'الوزن المستهدف (كغ)' },
  'Select Male or Female.': { fr: 'Choisissez Homme ou Femme.', ar: 'اختر ذكر أو أنثى.' },
  'Enter your target weight.': { fr: 'Saisissez votre poids cible.', ar: 'أدخل وزنك المستهدف.' },
  'Target weight must be 20–500 kg.': { fr: 'Le poids cible doit être compris entre 20 et 500 kg.', ar: 'يجب أن يكون الوزن المستهدف بين 20 و500 كغ.' },
  'Create routine': { fr: 'Créer un programme', ar: 'إنشاء روتين' },
  'Previous week': { fr: 'Semaine précédente', ar: 'الأسبوع السابق' },
  'Next week': { fr: 'Semaine suivante', ar: 'الأسبوع التالي' },
  'Used Cubyfit before?': { fr: 'Déjà utilisé Cubyfit ?', ar: 'هل استخدمت Cubyfit من قبل؟' },
  'Restore your data': { fr: 'Restaurer vos données', ar: 'استعادة بياناتك' },
  'Apple authorization could not be revoked automatically': { fr: 'L’autorisation Apple n’a pas pu être révoquée automatiquement', ar: 'تعذر إلغاء تفويض Apple تلقائيًا' },
  'You can still delete your Cubyfit account. After deletion, manually remove Cubyfit in iPhone Settings: your name, Sign in with Apple, Cubyfit, Stop Using Apple ID.': { fr: 'Vous pouvez toujours supprimer votre compte Cubyfit. Après la suppression, retirez manuellement Cubyfit dans Réglages sur iPhone : votre nom, Se connecter avec Apple, Cubyfit, Arrêter d’utiliser l’identifiant Apple.', ar: 'لا يزال بإمكانك حذف حساب Cubyfit. بعد الحذف، أزل Cubyfit يدويًا من إعدادات iPhone: اسمك، تسجيل الدخول باستخدام Apple، Cubyfit، إيقاف استخدام Apple ID.' },
  'Delete and show manual Apple steps': { fr: 'Supprimer et afficher les étapes Apple manuelles', ar: 'حذف وعرض خطوات Apple اليدوية' },
  'Apple authorization is unavailable on this device. You can still delete your account and revoke Apple authorization manually.': { fr: 'L’autorisation Apple n’est pas disponible sur cet appareil. Vous pouvez toujours supprimer votre compte et révoquer l’autorisation Apple manuellement.', ar: 'تفويض Apple غير متاح على هذا الجهاز. لا يزال بإمكانك حذف حسابك وإلغاء تفويض Apple يدويًا.' },
  'Confirming Apple authorization before deletion…': { fr: 'Confirmation de l’autorisation Apple avant la suppression…', ar: 'جارٍ تأكيد تفويض Apple قبل الحذف…' },
  'Apple authorization was cancelled. Automatic revocation did not occur.': { fr: 'L’autorisation Apple a été annulée. La révocation automatique n’a pas eu lieu.', ar: 'تم إلغاء تفويض Apple. لم يتم الإلغاء التلقائي.' },
  'Apple authorization could not be completed. Automatic revocation did not occur.': { fr: 'L’autorisation Apple n’a pas pu être finalisée. La révocation automatique n’a pas eu lieu.', ar: 'تعذر إتمام تفويض Apple. لم يتم الإلغاء التلقائي.' },
  'Your Cubyfit account deletion has started. Apple authorization was not revoked automatically. In iPhone Settings, open your name, then Sign in with Apple, choose Cubyfit, and tap Stop Using Apple ID.': { fr: 'La suppression de votre compte Cubyfit a commencé. L’autorisation Apple n’a pas été révoquée automatiquement. Dans Réglages sur iPhone, ouvrez votre nom, puis Se connecter avec Apple, choisissez Cubyfit et touchez Arrêter d’utiliser l’identifiant Apple.', ar: 'بدأ حذف حساب Cubyfit. لم يتم إلغاء تفويض Apple تلقائيًا. في إعدادات iPhone، افتح اسمك ثم تسجيل الدخول باستخدام Apple، اختر Cubyfit، واضغط إيقاف استخدام Apple ID.' },
  'Apple authorization was revoked. Your Cubyfit account deletion has started.': { fr: 'L’autorisation Apple a été révoquée. La suppression de votre compte Cubyfit a commencé.', ar: 'تم إلغاء تفويض Apple. بدأ حذف حساب Cubyfit.' },
  'Account data': { fr: 'Données du compte', ar: 'بيانات الحساب' },
  'Privacy and terms': { fr: 'Confidentialité et conditions', ar: 'الخصوصية والشروط' },
  'Up to date': { fr: 'À jour', ar: 'محدّث' },
  'Syncing…': { fr: 'Synchronisation…', ar: 'جارٍ المزامنة…' },
  'Offline — changes saved on this device': { fr: 'Hors ligne — modifications enregistrées sur cet appareil', ar: 'غير متصل — التغييرات محفوظة على هذا الجهاز' },
  'Sync temporarily unavailable': { fr: 'Synchronisation temporairement indisponible', ar: 'المزامنة غير متاحة مؤقتًا' },
  'Account synchronization paused for recovery': { fr: 'Synchronisation du compte suspendue pour récupération', ar: 'تم إيقاف مزامنة الحساب مؤقتًا لاستعادة البيانات' },
  'Account synchronization is paused for recovery.': { fr: 'La synchronisation du compte est suspendue pour récupération.', ar: 'مزامنة الحساب متوقفة مؤقتًا لاستعادة البيانات.' },
  'Account synchronization is paused for recovery. Changes remain on this device.': { fr: 'La synchronisation du compte est suspendue pour récupération. Les modifications restent sur cet appareil.', ar: 'مزامنة الحساب متوقفة مؤقتًا لاستعادة البيانات. تظل التغييرات محفوظة على هذا الجهاز.' },
  'Some changes need review': { fr: 'Certaines modifications nécessitent une vérification', ar: 'تحتاج بعض التغييرات إلى مراجعة' },
  'Restoring your account…': { fr: 'Restauration de votre compte…', ar: 'جارٍ استعادة حسابك…' },
  'Changes saved on this device': { fr: 'Modifications enregistrées sur cet appareil', ar: 'التغييرات محفوظة على هذا الجهاز' },
  'Cubyfit saves your fitness data on this device and automatically synchronizes it with your account when connected.': { fr: 'Cubyfit enregistre vos données de fitness sur cet appareil et les synchronise automatiquement avec votre compte lorsque vous êtes connecté.', ar: 'يحفظ Cubyfit بيانات اللياقة على هذا الجهاز ويزامنها تلقائيًا مع حسابك عند الاتصال.' },
  'This device previously kept account data local. Allow synchronization once to share it with your account.': { fr: 'Cet appareil conservait auparavant les données du compte localement. Autorisez la synchronisation une fois pour les partager avec votre compte.', ar: 'كان هذا الجهاز يحتفظ ببيانات الحساب محليًا. اسمح بالمزامنة مرة واحدة لمشاركتها مع حسابك.' },
  'Allow account synchronization': { fr: 'Autoriser la synchronisation du compte', ar: 'السماح بمزامنة الحساب' },
  'Some changes need account recovery. Your local changes remain saved on this device.': { fr: 'Certaines modifications nécessitent une récupération du compte. Vos modifications locales restent enregistrées sur cet appareil.', ar: 'تتطلب بعض التغييرات استعادة الحساب. تظل تغييراتك المحلية محفوظة على هذا الجهاز.' },
  'Some updates overlap with newer account data. Your local changes remain saved on this device; these items need review before the account can be marked up to date.': { fr: 'Certaines mises à jour chevauchent des données plus récentes du compte. Vos modifications locales restent enregistrées sur cet appareil ; ces éléments doivent être vérifiés avant que le compte puisse être indiqué comme à jour.', ar: 'تتداخل بعض التحديثات مع بيانات أحدث في الحساب. تظل تغييراتك المحلية محفوظة على هذا الجهاز؛ وتحتاج هذه العناصر إلى مراجعة قبل اعتبار الحساب محدثًا.' },
  'I explicitly authorize Cubyfit to store and automatically synchronize my fitness, workout, nutrition and body data with my account across devices.': { fr: 'J’autorise expressément Cubyfit à stocker et synchroniser automatiquement mes données de fitness, d’entraînement, de nutrition et corporelles avec mon compte sur mes appareils.', ar: 'أُصرّح صراحةً لـ Cubyfit بتخزين بيانات اللياقة والتمارين والتغذية والجسم ومزامنتها تلقائيًا مع حسابي عبر أجهزتي.' },
  'Sign-in account and data': { fr: 'Compte de connexion et données', ar: 'حساب تسجيل الدخول والبيانات' },
  'Restore your account': { fr: 'Restaurer votre compte', ar: 'استعادة حسابك' },
  'Your existing fitness data is saved with your account. Cubyfit will restore it to this device and keep it synchronized when connected.': { fr: 'Vos données de fitness sont enregistrées dans votre compte. Cubyfit les restaurera sur cet appareil et les synchronisera lorsque vous serez connecté.', ar: 'بيانات لياقتك محفوظة في حسابك. سيستعيدها Cubyfit على هذا الجهاز ويواصل مزامنتها عند الاتصال.' },
  'Authorization could not be saved. Please try again when connected.': { fr: 'Impossible d’enregistrer votre autorisation. Réessayez lorsque vous serez connecté.', ar: 'تعذر حفظ التصريح. حاول مجددًا عند الاتصال.' },
  'Account data permission needed': { fr: 'Autorisation des données du compte requise', ar: 'يلزم تصريح بيانات الحساب' },
  'Connection needed to open your account': { fr: 'Connexion requise pour ouvrir votre compte', ar: 'يلزم اتصال لفتح حسابك' },
  'Checking and restoring your account…': { fr: 'Vérification et restauration de votre compte…', ar: 'جارٍ التحقق من حسابك واستعادته…' },
  'This device previously kept fitness data local. Allow account sync once to restore and share it across your devices.': { fr: 'Cet appareil conservait auparavant les données de fitness localement. Autorisez une fois la synchronisation du compte pour les restaurer et les partager entre vos appareils.', ar: 'كان هذا الجهاز يحتفظ ببيانات اللياقة محليًا. اسمح بمزامنة الحساب مرة واحدة لاستعادتها ومشاركتها عبر أجهزتك.' },
  'Your data remains saved on this device. Cubyfit will continue automatically when the connection returns.': { fr: 'Vos données restent enregistrées sur cet appareil. Cubyfit reprendra automatiquement lorsque la connexion reviendra.', ar: 'تظل بياناتك محفوظة على هذا الجهاز. سيواصل Cubyfit تلقائيًا عند عودة الاتصال.' },
  'Your data remains saved on this device while we check your account.': { fr: 'Vos données restent enregistrées sur cet appareil pendant la vérification de votre compte.', ar: 'تظل بياناتك محفوظة على هذا الجهاز أثناء التحقق من حسابك.' },
});

// Home dashboard (week calendar, daily progress, workout / habits / nutrition summaries).
Object.assign(phrases, {
  'Hi': { fr: 'Salut', ar: 'مرحبًا' },
  'No goals yet': { fr: 'Aucun objectif pour l’instant', ar: 'لا أهداف بعد' },
  'Nothing to track for this day': { fr: 'Rien à suivre ce jour-là', ar: 'لا شيء للمتابعة في هذا اليوم' },
  'No goals to track for this day': { fr: 'Aucun objectif à suivre ce jour-là', ar: 'لا أهداف للمتابعة في هذا اليوم' },
  'All goals met': { fr: 'Tous les objectifs sont atteints', ar: 'اكتملت كل الأهداف' },
  'Not started yet': { fr: 'Pas encore commencé', ar: 'لم يبدأ بعد' },
  'Calories': { fr: 'Calories', ar: 'السعرات' },
  'Workout': { fr: 'Séance', ar: 'التمرين' },
  'Planned': { fr: 'Prévue', ar: 'مخطط' },
  'Planned today': { fr: 'Prévue aujourd’hui', ar: 'مخطط اليوم' },
  'Rest day': { fr: 'Jour de repos', ar: 'يوم راحة' },
  'Recovery counts': { fr: 'La récupération compte', ar: 'الراحة جزء من التقدم' },
  'Not logged': { fr: 'Non enregistrée', ar: 'لم يُسجَّل' },
  'Not planned': { fr: 'Non prévue', ar: 'غير مخطط' },
  'No workout logged': { fr: 'Aucune séance enregistrée', ar: 'لم يُسجَّل أي تمرين' },
  'No workout planned': { fr: 'Aucune séance prévue', ar: 'لا تمرين مخطط' },
  'Plan one in Train': { fr: 'Planifiez-en une dans Entraînements', ar: 'خطّط لتمرين في التمارين' },
  'Create a routine in Train': { fr: 'Créez un programme dans Entraînements', ar: 'أنشئ روتينًا في التمارين' },
  'Workout session': { fr: 'Séance en cours', ar: 'جلسة تمرين' },
  'sets': { fr: 'séries', ar: 'مجموعات' },
  'Open Train': { fr: 'Ouvrir Entraînements', ar: 'افتح التمارين' },
  'Outer ring': { fr: 'Anneau extérieur', ar: 'الحلقة الخارجية' },
  'Middle ring': { fr: 'Anneau du milieu', ar: 'الحلقة الوسطى' },
  'Inner ring': { fr: 'Anneau intérieur', ar: 'الحلقة الداخلية' },
  'no goal': { fr: 'aucun objectif', ar: 'بلا هدف' },
  'Cubyfit Pro': { fr: 'Cubyfit Pro', ar: 'Cubyfit Pro' },
  'No progress recorded yet': { fr: 'Aucun progrès enregistré pour l’instant', ar: 'لا يوجد تقدم مسجل بعد' },
  'No weigh-ins yet. Add weight': { fr: 'Aucune pesée. Ajouter le poids', ar: 'لا أوزان مسجلة بعد. أضف الوزن' },
  'Latest weight': { fr: 'Dernier poids', ar: 'أحدث وزن' },
  'kg': { fr: 'kg', ar: 'كغ' },
  'kg since start': { fr: 'kg depuis le début', ar: 'كغ منذ البداية' },
  'Open weight details': { fr: 'Ouvrir le détail du poids', ar: 'افتح تفاصيل الوزن' },
  'Add weight': { fr: 'Ajouter le poids', ar: 'أضف الوزن' },
  'Add your first habit': { fr: 'Ajoutez votre première habitude', ar: 'أضف عادتك الأولى' },
  'None due today': { fr: 'Aucune prévue aujourd’hui', ar: 'لا عادات اليوم' },
  'All done today': { fr: 'Tout est fait aujourd’hui', ar: 'اكتمل كل شيء اليوم' },
  'Next:': { fr: 'Suivante :', ar: 'التالية:' },
  'done': { fr: 'faites', ar: 'مكتملة' },
  'To do': { fr: 'À faire', ar: 'للإنجاز' },
  'Add progress to': { fr: 'Ajouter une progression à', ar: 'أضف تقدمًا إلى' },
  'Open Habits': { fr: 'Ouvrir Habitudes', ar: 'افتح العادات' },
  'Your habits': { fr: 'Vos habitudes', ar: 'عاداتك' },
  'No habits yet.': { fr: 'Aucune habitude pour l’instant.', ar: 'لا عادات بعد.' },
  'No habits due today.': { fr: 'Aucune habitude prévue aujourd’hui.', ar: 'لا عادات مجدولة اليوم.' },
  'Add habits': { fr: 'Ajouter des habitudes', ar: 'أضف عادات' },
  'Eaten': { fr: 'Consommées', ar: 'المستهلكة' },
  'Open Nutrition': { fr: 'Ouvrir Nutrition', ar: 'افتح التغذية' },
  'kcal left': { fr: 'kcal restantes', ar: 'سعرة متبقية' },
  'kcal over target': { fr: 'kcal au-delà de l’objectif', ar: 'سعرة فوق الهدف' },
  'kcal consumed': { fr: 'kcal consommées', ar: 'سعرة مستهلكة' },
  'Set a calorie target on the Nutrition tab': { fr: 'Définissez un objectif calorique dans Nutrition', ar: 'حدّد هدف السعرات في التغذية' },
  "Loading today's progress": { fr: 'Chargement du progrès du jour', ar: 'جارٍ تحميل تقدم اليوم' },
  "Could not load today's progress.": { fr: 'Impossible de charger le progrès du jour.', ar: 'تعذر تحميل تقدم اليوم.' },
});

// Onboarding redesign (body profile → birthday → height → weight → goal → rhythm → setup).
Object.assign(phrases, {
  'Which body should we plan around?': { fr: 'Sur quel profil corporel baser votre plan ?', ar: 'على أي جسم نبني خطتك؟' },
  'When were you born?': { fr: 'Quelle est votre date de naissance ?', ar: 'متى وُلدت؟' },
  'How tall are you?': { fr: 'Quelle est votre taille ?', ar: 'كم طولك؟' },
  'What do you weigh today?': { fr: 'Combien pesez-vous aujourd’hui ?', ar: 'كم وزنك اليوم؟' },
  'What matters most right now?': { fr: 'Qu’est-ce qui compte le plus en ce moment ?', ar: 'ما الأهم بالنسبة لك الآن؟' },
  'How much have you trained before?': { fr: 'Quelle est votre expérience de l’entraînement ?', ar: 'ما مقدار تدريبك السابق؟' },
  'This sets calorie estimates and the body model. It also picks your look — both can be changed later.': { fr: 'Cela sert aux estimations caloriques et au modèle corporel, et choisit votre style. Les deux sont modifiables plus tard.', ar: 'يحدد هذا تقديرات السعرات ونموذج الجسم، ويختار مظهر التطبيق. يمكنك تغيير الاثنين لاحقًا.' },
  'Your age changes how much energy your body uses at rest.': { fr: 'Votre âge influence l’énergie que votre corps dépense au repos.', ar: 'يؤثر عمرك في مقدار الطاقة التي يستهلكها جسمك أثناء الراحة.' },
  'Drag the line, or use the buttons.': { fr: 'Faites glisser la règle ou utilisez les boutons.', ar: 'اسحب المسطرة أو استخدم الأزرار.' },
  'Roughly is fine — you can log your real weight any morning.': { fr: 'Une estimation suffit : vous pourrez noter votre poids réel n’importe quel matin.', ar: 'تقدير تقريبي يكفي، ويمكنك تسجيل وزنك الفعلي في أي صباح.' },
  'Pick one. Everything else still counts — this just sets the priority.': { fr: 'Choisissez-en un. Le reste compte toujours : cela fixe seulement la priorité.', ar: 'اختر واحدًا. كل شيء آخر يبقى مهمًا، وهذا يحدد الأولوية فقط.' },
  'YOU': { fr: 'VOUS', ar: 'أنت' },
  'GOAL': { fr: 'OBJECTIF', ar: 'الهدف' },
  'RHYTHM': { fr: 'RYTHME', ar: 'الإيقاع' },
  'Onboarding progress': { fr: 'Progression de la configuration', ar: 'تقدم الإعداد' },
  'Volt look': { fr: 'Style Volt', ar: 'مظهر Volt' },
  'Lotus look': { fr: 'Style Lotus', ar: 'مظهر Lotus' },
  'Prefer not to say': { fr: 'Je préfère ne pas répondre', ar: 'أفضّل عدم الإجابة' },
  'DAY': { fr: 'JOUR', ar: 'اليوم' },
  'MONTH': { fr: 'MOIS', ar: 'الشهر' },
  'YEAR': { fr: 'ANNÉE', ar: 'السنة' },
  'Day': { fr: 'Jour', ar: 'اليوم' },
  'Month': { fr: 'Mois', ar: 'الشهر' },
  'Year': { fr: 'Année', ar: 'السنة' },
  'You must be at least 18 years old to continue.': { fr: 'Vous devez avoir au moins 18 ans pour continuer.', ar: 'يجب أن يكون عمرك 18 عامًا على الأقل للمتابعة.' },
  'years old. Happy birthday!': { fr: 'ans. Joyeux anniversaire !', ar: 'سنة. عيد ميلاد سعيد!' },
  'centimetres': { fr: 'centimètres', ar: 'سنتيمتر' },
  'feet': { fr: 'pieds', ar: 'قدم' },
  'inches': { fr: 'pouces', ar: 'بوصة' },
  'Increase height': { fr: 'Augmenter la taille', ar: 'زيادة الطول' },
  'Decrease height': { fr: 'Diminuer la taille', ar: 'إنقاص الطول' },
  'ft / in': { fr: 'pi / po', ar: 'قدم / بوصة' },
  'lb': { fr: 'lb', ar: 'رطل' },
  'kilograms': { fr: 'kilogrammes', ar: 'كيلوغرام' },
  'pounds': { fr: 'livres', ar: 'رطل' },
  'Increase weight': { fr: 'Augmenter le poids', ar: 'زيادة الوزن' },
  'Decrease weight': { fr: 'Diminuer le poids', ar: 'إنقاص الوزن' },
  'Scroll the ruler or hold a button': { fr: 'Faites défiler la règle ou maintenez un bouton', ar: 'مرّر المسطرة أو اضغط مطولًا على زر' },
  'Under': { fr: 'Sous', ar: 'أقل' },
  'Typical range': { fr: 'Plage habituelle', ar: 'النطاق المعتاد' },
  'Above': { fr: 'Au-dessus', ar: 'أعلى' },
  'High': { fr: 'Élevé', ar: 'مرتفع' },
  'A rough reference for height and weight, not a verdict on your health.': { fr: 'Un repère approximatif entre taille et poids, pas un avis sur votre santé.', ar: 'مرجع تقريبي للطول والوزن، وليس حكمًا على صحتك.' },
  'A gentle calorie deficit with steady training.': { fr: 'Un léger déficit calorique et un entraînement régulier.', ar: 'عجز معتدل في السعرات مع تدريب منتظم.' },
  'Build muscle': { fr: 'Prendre du muscle', ar: 'بناء العضلات' },
  'A small calorie surplus and progressive strength work.': { fr: 'Un léger surplus calorique et un travail de force progressif.', ar: 'فائض بسيط في السعرات وتمارين قوة متدرجة.' },
  'Get fitter': { fr: 'Être en meilleure forme', ar: 'تحسين اللياقة' },
  'Train consistently and eat around maintenance.': { fr: 'S’entraîner régulièrement et manger autour de la maintenance.', ar: 'تدرّب بانتظام وتناول ما يقارب سعرات الثبات.' },
  'Daily habits first. Training and food follow.': { fr: 'Les habitudes quotidiennes d’abord. L’entraînement et l’alimentation suivent.', ar: 'العادات اليومية أولًا، ثم التدريب والطعام.' },
  'New to it': { fr: 'Débutant', ar: 'مبتدئ' },
  'Little or no regular training so far.': { fr: 'Peu ou pas d’entraînement régulier jusqu’ici.', ar: 'تدريب منتظم قليل أو معدوم حتى الآن.' },
  'Consistent': { fr: 'Régulier', ar: 'منتظم' },
  'Training regularly for about 6 months to 2 years.': { fr: 'Entraînement régulier depuis environ 6 mois à 2 ans.', ar: 'تدريب منتظم منذ نحو 6 أشهر إلى سنتين.' },
  'Experienced': { fr: 'Expérimenté', ar: 'متمرّس' },
  'Training regularly for more than 2 years.': { fr: 'Entraînement régulier depuis plus de 2 ans.', ar: 'تدريب منتظم منذ أكثر من سنتين.' },
  'Pick the one that fits best.': { fr: 'Choisissez ce qui vous correspond le mieux.', ar: 'اختر الأنسب لك.' },
  'Metric': { fr: 'Métrique', ar: 'متري' },
  'Imperial': { fr: 'Impérial', ar: 'إمبراطوري' },
  'Set up Cubyfit': { fr: 'Configurer Cubyfit', ar: 'إعداد Cubyfit' },
  'Before we set things up': { fr: 'Avant de tout configurer', ar: 'قبل أن نبدأ الإعداد' },
  'Cubyfit member': { fr: 'Membre Cubyfit', ar: 'عضو Cubyfit' },
  'Accept the Terms and authorize account data synchronization before continuing.': { fr: 'Acceptez les Conditions et autorisez la synchronisation des données du compte pour continuer.', ar: 'وافق على الشروط واسمح بمزامنة بيانات الحساب للمتابعة.' },
  'Answer every question before continuing.': { fr: 'Répondez à chaque question pour continuer.', ar: 'أجب عن كل الأسئلة للمتابعة.' },
  'Account changed during onboarding': { fr: 'Le compte a changé pendant la configuration', ar: 'تغيّر الحساب أثناء الإعداد' },
  'This account already has a fitness profile. Cubyfit is restoring it automatically.': { fr: 'Ce compte a déjà un profil. Cubyfit le restaure automatiquement.', ar: 'لهذا الحساب ملف لياقة بالفعل، ويستعيده Cubyfit تلقائيًا.' },
  'We couldn’t finish setting up. Check your connection and try again — your answers are kept.': { fr: 'La configuration n’a pas pu aboutir. Vérifiez votre connexion et réessayez : vos réponses sont conservées.', ar: 'تعذر إكمال الإعداد. تحقق من اتصالك وحاول مجددًا، فإجاباتك محفوظة.' },
  'Setup paused': { fr: 'Configuration interrompue', ar: 'توقف الإعداد مؤقتًا' },
  'Try again': { fr: 'Réessayer', ar: 'إعادة المحاولة' },
  'Review my answers': { fr: 'Revoir mes réponses', ar: 'مراجعة إجاباتي' },
  'Setting up your Cubyfit': { fr: 'Configuration de votre Cubyfit', ar: 'جارٍ إعداد Cubyfit' },
  'Saving your profile on this device': { fr: 'Enregistrement de votre profil sur cet appareil', ar: 'جارٍ حفظ ملفك على هذا الجهاز' },
}, {
  // Nutrition page redesign (calorie summary, Macros, Meals) and the Add Food meal picker.
  'Meals': { fr: 'Repas', ar: 'الوجبات' },
  'MEAL': { fr: 'REPAS', ar: 'الوجبة' },
  'Macros': { fr: 'Macros', ar: 'المغذيات الكبرى' },
  'Targets': { fr: 'Objectifs', ar: 'الأهداف' },
  'Nutrition targets': { fr: 'Objectifs nutritionnels', ar: 'أهداف التغذية' },
  'Show this week': { fr: 'Afficher cette semaine', ar: 'عرض هذا الأسبوع' },
  'Set your own target to see calories left': { fr: 'Définissez votre objectif pour voir les calories restantes', ar: 'حدّد هدفك لعرض السعرات المتبقية' },
  'Loading nutrition': { fr: 'Chargement de la nutrition', ar: 'جارٍ تحميل التغذية' },
  'CALORIE SUMMARY SHOWS': { fr: 'LE RÉSUMÉ AFFICHE', ar: 'يعرض ملخص السعرات' },
  'Calories left': { fr: 'Calories restantes', ar: 'السعرات المتبقية' },
  'Calories eaten': { fr: 'Calories consommées', ar: 'السعرات المستهلكة' },
  'Target minus what you have eaten, e.g. "2,380 kcal left".': { fr: 'L’objectif moins ce que vous avez mangé, par ex. « 2 380 kcal restantes ».', ar: 'الهدف ناقص ما تناولته، مثل «2,380 سعرة متبقية».' },
  'What you have eaten so far, e.g. "220 kcal consumed".': { fr: 'Ce que vous avez mangé jusqu’ici, par ex. « 220 kcal consommées ».', ar: 'ما تناولته حتى الآن، مثل «220 سعرة مستهلكة».' },
  'The bar fills toward the same target either way.': { fr: 'La barre progresse vers le même objectif dans les deux cas.', ar: 'يمتلئ الشريط نحو الهدف نفسه في الحالتين.' },
  'Used for your calorie bar and macro bars.': { fr: 'Utilisés pour la barre des calories et les barres des macros.', ar: 'تُستخدم لشريط السعرات وأشرطة المغذيات.' },
  'Set your daily targets': { fr: 'Définissez vos objectifs quotidiens', ar: 'حدّد أهدافك اليومية' },
  'Add food': { fr: 'Ajouter un aliment', ar: 'إضافة طعام' },
  'Edit entry': { fr: 'Modifier l’entrée', ar: 'تعديل الإدخال' },
  'Save entry': { fr: 'Enregistrer l’entrée', ar: 'حفظ الإدخال' },
  'Delete entry': { fr: 'Supprimer l’entrée', ar: 'حذف الإدخال' },
  'Enter a valid quantity.': { fr: 'Saisissez une quantité valide.', ar: 'أدخل كمية صحيحة.' },
  'Quantity must be above zero.': { fr: 'La quantité doit être supérieure à zéro.', ar: 'يجب أن تكون الكمية أكبر من صفر.' },
  'This measurement is unavailable for this food.': { fr: 'Cette mesure n’est pas disponible pour cet aliment.', ar: 'هذا القياس غير متاح لهذا الطعام.' },
  'Portion must be at most 10,000 g.': { fr: 'La portion ne doit pas dépasser 10 000 g.', ar: 'يجب ألا تتجاوز الحصة 10,000 غ.' },
});
