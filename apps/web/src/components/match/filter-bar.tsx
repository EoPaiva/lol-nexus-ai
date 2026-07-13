'use client';

import { useEffect, useRef, useState, type ChangeEvent, type ReactElement } from 'react';

export interface FilterBarValue {
  queueId?: number;
  result?: 'win' | 'loss';
  champion?: string;
}

export interface FilterBarProps {
  value: FilterBarValue;
  onChange: (value: FilterBarValue) => void;
}

interface QueueOption {
  id: number;
  label: string;
}

// Mesma ordem exigida pelo brief da Task 13.
const QUEUE_OPTIONS: readonly QueueOption[] = [
  { id: 420, label: 'Ranked Solo/Duo' },
  { id: 440, label: 'Ranked Flex' },
  { id: 450, label: 'ARAM' },
  { id: 400, label: 'Normal Draft' },
  { id: 1750, label: 'Arena' },
];

const CHAMPION_DEBOUNCE_MS = 300;

type ResultTone = 'gold' | 'blood' | 'steel';

const RESULT_TONE_ACTIVE_CLASS: Record<ResultTone, string> = {
  gold: 'border-hextech-gold bg-hextech-gold text-abyss',
  blood: 'border-blood bg-blood text-parchment',
  steel: 'border-steel bg-steel text-abyss',
};

const RESULT_TONE_INACTIVE_CLASS: Record<ResultTone, string> = {
  gold: 'border-hextech-gold text-hextech-gold hover:bg-hextech-gold/10',
  blood: 'border-blood text-blood-bright hover:bg-blood/10',
  steel: 'border-steel text-steel hover:bg-steel/10',
};

function pillClass(tone: ResultTone, active: boolean): string {
  return [
    'clip-hex border px-4 py-1.5 font-display text-xs uppercase tracking-[0.15em] transition-colors duration-200',
    active ? RESULT_TONE_ACTIVE_CLASS[tone] : RESULT_TONE_INACTIVE_CLASS[tone],
  ].join(' ');
}

const FIELD_CLASS =
  'clip-hex border border-steel bg-panel px-4 py-1.5 text-sm text-parchment placeholder:text-steel focus:border-hextech-gold focus:outline-none';

/**
 * Barra de filtros do histórico: select de fila, toggle de resultado
 * (Vitória/Derrota/Todas) e input de campeão com debounce de 300ms. Só o
 * texto do campeão é debounced — select e toggle disparam `onChange`
 * imediatamente. O texto digitado vive em estado local para não travar a
 * digitação enquanto o debounce aguarda.
 */
export function FilterBar({ value, onChange }: FilterBarProps): ReactElement {
  const [championText, setChampionText] = useState(value.champion ?? '');

  // Refs para sempre ler o `value`/`onChange` mais recentes dentro do timer
  // do debounce sem precisar incluí-los nas deps do efeito (o que faria o
  // debounce reiniciar a cada mudança de fila/resultado, não só de texto).
  const valueRef = useRef(value);
  valueRef.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const timeout = setTimeout(() => {
      const trimmed = championText.trim();
      onChangeRef.current({ ...valueRef.current, champion: trimmed || undefined });
    }, CHAMPION_DEBOUNCE_MS);

    return () => clearTimeout(timeout);
  }, [championText]);

  function handleQueueChange(event: ChangeEvent<HTMLSelectElement>): void {
    const raw = event.target.value;
    onChange({ ...value, queueId: raw === '' ? undefined : Number(raw) });
  }

  function handleResultChange(result: 'win' | 'loss' | undefined): void {
    onChange({ ...value, result });
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:gap-6">
      <div className="flex flex-col gap-1">
        <label htmlFor="filter-queue" className="text-xs uppercase tracking-[0.15em] text-steel">
          Fila
        </label>
        <select
          id="filter-queue"
          value={value.queueId !== undefined ? String(value.queueId) : ''}
          onChange={handleQueueChange}
          className={FIELD_CLASS}
        >
          <option value="">Todas</option>
          {QUEUE_OPTIONS.map((queue) => (
            <option key={queue.id} value={queue.id}>
              {queue.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1">
        <span className="text-xs uppercase tracking-[0.15em] text-steel">Resultado</span>
        <div className="flex gap-2" role="group" aria-label="Filtrar por resultado">
          <button
            type="button"
            aria-pressed={value.result === 'win'}
            onClick={() => handleResultChange('win')}
            className={pillClass('gold', value.result === 'win')}
          >
            Vitória
          </button>
          <button
            type="button"
            aria-pressed={value.result === 'loss'}
            onClick={() => handleResultChange('loss')}
            className={pillClass('blood', value.result === 'loss')}
          >
            Derrota
          </button>
          <button
            type="button"
            aria-pressed={value.result === undefined}
            onClick={() => handleResultChange(undefined)}
            className={pillClass('steel', value.result === undefined)}
          >
            Todas
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <label
          htmlFor="filter-champion"
          className="text-xs uppercase tracking-[0.15em] text-steel"
        >
          Campeão
        </label>
        <input
          id="filter-champion"
          type="text"
          value={championText}
          onChange={(event) => setChampionText(event.target.value)}
          placeholder="Filtrar por campeão..."
          className={FIELD_CLASS}
        />
      </div>
    </div>
  );
}
