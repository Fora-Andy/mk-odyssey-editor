import CombatFields from './enemy-form/CombatFields';
import DefenceFields from './enemy-form/DefenceFields';
import IdentityFields from './enemy-form/IdentityFields';
import NotesFields from './enemy-form/NotesFields';
import RewardsFields from './enemy-form/RewardsFields';
import SummonFields from './enemy-form/SummonFields';
import WreckageFields from './enemy-form/WreckageFields';
import type { EnemyFormProps } from './enemy-form/shared';

export default function EnemyForm({ record, lang, t, update, onArtFile }: EnemyFormProps) {
  const isWreckage = record.color === 'wreckage';
  return (
    <div className="form">
      <IdentityFields record={record} lang={lang} t={t} update={update} />
      <CombatFields record={record} lang={lang} t={t} update={update} />
      {isWreckage && <WreckageFields record={record} lang={lang} t={t} update={update} />}
      {!isWreckage && <DefenceFields record={record} lang={lang} t={t} update={update} />}
      <RewardsFields record={record} lang={lang} t={t} update={update} />
      {!isWreckage && <SummonFields record={record} lang={lang} t={t} update={update} />}
      <NotesFields record={record} lang={lang} t={t} update={update} onArtFile={onArtFile} />
    </div>
  );
}
