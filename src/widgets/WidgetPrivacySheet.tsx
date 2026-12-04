import React, { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';
import { repo } from '../data/db';
import { useApp } from '../state/app';
import { Text } from '../ui/LocalizedText';
import { message } from '../ui/components';
import { fonts } from '../ui/theme';
import { usePalette } from '../ui/voltKit';

const copy = {
  en: { data: 'Show daily data', detail: 'Show habit and exercise names', note: 'Widgets can remain visible on your Home Screen while your phone is locked. Turning off daily data replaces all four widgets with a neutral message.' },
  fr: { data: 'Afficher les données du jour', detail: 'Afficher les noms des habitudes et exercices', note: 'Les widgets peuvent rester visibles lorsque le téléphone est verrouillé. Désactiver les données remplace les quatre widgets par un message neutre.' },
  ar: { data: 'إظهار بيانات اليوم', detail: 'إظهار أسماء العادات والتمارين', note: 'قد تبقى الأدوات ظاهرة على الشاشة الرئيسية عند قفل الهاتف. إيقاف البيانات يستبدل الأدوات الأربع برسالة محايدة.' },
} as const;

export function WidgetPrivacySheet({ onChanged }: { onChanged: () => void }) {
  const { language } = useApp();
  const p = usePalette();
  const [showData, setShowData] = useState(true);
  const [showNames, setShowNames] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void repo.preferences().then(rows => {
      if (!active) return;
      const prefs = new Map(rows.map(row => [row.key, row.value]));
      setShowData(prefs.get('widgets:show-data') !== 'false');
      setShowNames(prefs.get('widgets:show-names') === 'true');
    }).catch(message);
    return () => { active = false; };
  }, []);
  async function change(key: 'widgets:show-data' | 'widgets:show-names', value: boolean) {
    if (busy) return;
    setBusy(true);
    if (key === 'widgets:show-data') setShowData(value); else setShowNames(value);
    try { await repo.setPreference(key, String(value)); onChanged(); }
    catch (error) { if (key === 'widgets:show-data') setShowData(!value); else setShowNames(!value); message(error); }
    finally { setBusy(false); }
  }
  const labels = copy[language];
  return <View style={{ gap: 18, paddingBottom: 8 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Text style={{ flex: 1, color: p.text, fontFamily: fonts.semibold, fontSize: 15 }}>{labels.data}</Text>
      <Switch value={showData} disabled={busy} onValueChange={value => { void change('widgets:show-data', value); }} accessibilityLabel={labels.data}/>
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Text style={{ flex: 1, color: p.text, fontFamily: fonts.semibold, fontSize: 15 }}>{labels.detail}</Text>
      <Switch value={showNames} disabled={busy || !showData} onValueChange={value => { void change('widgets:show-names', value); }} accessibilityLabel={labels.detail}/>
    </View>
    <Text style={{ color: p.muted, fontFamily: fonts.medium, fontSize: 12, lineHeight: 18 }}>{labels.note}</Text>
  </View>;
}
