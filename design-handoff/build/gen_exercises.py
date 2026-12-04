import json, os
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
rows = json.load(open(os.path.join(ROOT, 'src', 'data', 'catalog', 'exercises.json'), encoding='utf-8'))
want = ['barbell bench press','dumbbell bench press','incline dumbbell press','push-up','dumbbell fly','cable crossover','chest dip',
 'barbell shoulder press','dumbbell lateral raise','dumbbell shoulder press','face pull','dumbbell rear delt','barbell upright row',
 'triceps pushdown','cable triceps','skull crusher','barbell curl','dumbbell hammer curl','dumbbell alternate biceps curl','preacher curl',
 'pull-up','lat pulldown','barbell bent over row','dumbbell one arm row','seated cable row','barbell deadlift','barbell romanian deadlift','back extension','chin-up',
 'barbell full squat','barbell front squat','leg press','dumbbell lunge','leg extension','lever lying leg curl','barbell glute bridge','barbell hip thrust','dumbbell step-up','bulgarian split squat',
 'barbell standing calf raise','dumbbell seated calf raise','plank','crunch','hanging leg raise','cable twist','russian twist','side plank','bicycle crunch','mountain climber',
 'run','stationary bike','rowing','jump rope','burpee','kettlebell swing','farmers walk']
def pick(w):
    for r in rows:
        if r['name'].lower() == w: return r
    for r in rows:
        if r['name'].lower().startswith(w): return r
    for r in rows:
        if w in r['name'].lower(): return r
out, seen = [], set()
for w in want:
    r = pick(w)
    if not r or r['name'] in seen: continue
    seen.add(r['name'])
    steps = (r.get('instruction_steps') or {}).get('en') or []
    out.append({'id': 'x%02d' % len(out), 'name': r['name'].title().replace("'S", "'s"), 'cat': r['category'], 'eq': r['equipment'], 'muscle': r['target_muscle'], 'group': r['muscle_group'],
                'metric': 'duration' if r['category'] == 'cardio' or 'plank' in r['name'].lower() else 'weight_reps' if r['equipment'] not in ('body weight',) else 'reps',
                'steps': steps[:4]})
json.dump(out, open(os.path.join(os.path.dirname(__file__), 'data', 'exercises.json'), 'w'), ensure_ascii=False)
print(len(out), [o['name'] for o in out][:60])
