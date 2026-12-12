import type { Answer, Question } from './model';

export function QuestionInput({
  question,
  value,
  onChange,
  disabled,
}: {
  question: Question;
  value: Answer | undefined;
  onChange: (value: Answer | null) => void;
  disabled?: boolean;
}) {
  const selected = Array.isArray(value) ? value : [];
  return (
    <fieldset className="space-y-3 min-w-0" disabled={disabled}>
      <legend className="font-semibold break-words">
        {question.text} {question.required ? '(obligatoria)' : '(opcional)'}
      </legend>
      {question.help && <p className="quiet whitespace-pre-wrap break-words">{question.help}</p>}
      {question.kind === 'abierta' ? (
        <textarea
          aria-label="Respuesta abierta"
          className="input"
          maxLength={question.maxLength ?? 500}
          value={typeof value === 'string' ? value : ''}
          onChange={(event) => onChange(event.target.value || null)}
        />
      ) : (
        <div className="grid gap-2">
          {question.kind === 'multiple' && question.maxSelection && (
            <p className="quiet">Máximo {question.maxSelection} opciones.</p>
          )}
          {question.options.map((option) => (
            <label
              className="flex items-start gap-3 rounded-md border border-slate-200 p-3 break-words"
              key={option.id}
            >
              <input
                type={question.kind === 'multiple' ? 'checkbox' : 'radio'}
                name={question.id}
                checked={
                  question.kind === 'multiple' ? selected.includes(option.id) : value === option.id
                }
                disabled={
                  question.kind === 'multiple' &&
                  !selected.includes(option.id) &&
                  selected.length >= (question.maxSelection ?? question.options.length)
                }
                onChange={(event) => {
                  if (question.kind !== 'multiple') return onChange(option.id);
                  const next = event.target.checked
                    ? [...selected, option.id]
                    : selected.filter((id) => id !== option.id);
                  onChange(next.length ? next : null);
                }}
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
      )}
      {!question.required && value && (
        <button type="button" className="button" onClick={() => onChange(null)}>
          Quitar respuesta
        </button>
      )}
    </fieldset>
  );
}
