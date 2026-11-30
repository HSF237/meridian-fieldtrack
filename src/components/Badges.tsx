import type { ReactNode } from 'react';
import { INTEREST_LABEL, INVITE_LABEL, MEETING_STATUS_LABEL, stageLabel } from '../lib/format';
import type { Interest, InviteStatus, MeetingStatus, Stage } from '../lib/types';
import Icon from './Icon';
import { Tabs, type Tone } from './ui';

export function Chip({ tone = 'plain', dot = false, children }: { tone?: Tone; dot?: boolean; children: ReactNode }) {
  return (
    <span className={`chip ${tone === 'plain' ? '' : tone}`}>
      {dot && <span className="dot" />}
      {children}
    </span>
  );
}

const STAGE_TONE: Record<Stage, Tone> = {
  new: 'plain',
  met: 'cold',
  proposal: 'brand',
  negotiation: 'warm',
  won: 'good',
  lost: 'plain',
};

const MEETING_TONE: Record<MeetingStatus, Tone> = {
  scheduled: 'brand',
  done: 'good',
  no_show: 'warn',
  cancelled: 'plain',
};

const INVITE_TONE: Record<InviteStatus, Tone> = { invited: 'warn', accepted: 'good', declined: 'plain' };

export function InterestBadge({ value }: { value: Interest }) {
  return (
    <Chip tone={value} dot>
      {INTEREST_LABEL[value]}
    </Chip>
  );
}

export function StageBadge({ value }: { value: Stage }) {
  return <Chip tone={STAGE_TONE[value]}>{stageLabel(value)}</Chip>;
}

export function MeetingStatusBadge({ value }: { value: MeetingStatus }) {
  return (
    <Chip tone={MEETING_TONE[value]} dot={value === 'scheduled'}>
      {MEETING_STATUS_LABEL[value]}
    </Chip>
  );
}

export function InviteBadge({ value }: { value: InviteStatus }) {
  return (
    <Chip tone={INVITE_TONE[value]} dot={value !== 'declined'}>
      {INVITE_LABEL[value]}
    </Chip>
  );
}

const INTERESTS: Interest[] = ['hot', 'warm', 'cold'];

export function InterestPicker({ value, onChange }: { value: Interest; onChange: (value: Interest) => void }) {
  return (
    <Tabs
      className="interest"
      value={value}
      onChange={onChange}
      options={INTERESTS.map((i) => ({ value: i, label: INTEREST_LABEL[i], className: i }))}
    />
  );
}

export function ChipPicker({
  options,
  value,
  onChange,
}: {
  options: string[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  return (
    <div className="chips">
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <button
            key={o}
            type="button"
            className="pick"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}
          >
            {on && <Icon name="check" className="h-4 w-4" />}
            {o}
          </button>
        );
      })}
    </div>
  );
}
