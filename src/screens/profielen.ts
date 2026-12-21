// Profiles: the list of household members and the edit form.

import { fmt0, fmt1, fmtInput, parseList, parseNumber } from '../lib/format';
import type { ActivityLevel, MealType, Profile, Sex } from '../lib/model';
import { MEAL_TYPES } from '../lib/model';
import { deleteProfile, getProfile, listProfiles, newProfile, saveProfile } from '../lib/profiles';
import { ACTIVITY_FACTORS, dailyTarget, mealTargets } from '../lib/targets';
import { card, DISCLAIMER, header, notice, targetTable } from '../ui/components';
import { el, mount, toast } from '../ui/dom';

export const ACTIVITY_LABELS: Record<ActivityLevel, string> = {
  zittend: 'Zittend: kantoorwerk, weinig lopen',
  licht: 'Licht actief: dagelijks wat wandelen of fietsen',
  matig: 'Matig actief: veel op de been',
  actief: 'Actief: lichamelijk werk',
  zeer_actief: 'Zeer actief: zwaar lichamelijk werk',
};

export const MEAL_LABELS: Record<MealType, string> = {
  ontbijt: 'Ontbijt',
  lunch: 'Lunch',
  diner: 'Diner',
  tussendoor: 'Tussendoortjes',
};

export async function renderProfiles(root: HTMLElement): Promise<void> {
  const profiles = await listProfiles();
  mount(
    root,
    header('Profielen', { subtitle: 'Iedereen in huis krijgt een eigen doel.' }),
    profiles.length === 0
      ? card(el('p', null, 'Nog geen profielen. Maak er een voor iedereen die meeëet.'))
      : profiles.map((p) => {
          const t = dailyTarget(p);
          return el(
            'a',
            { class: 'card list-item', href: `#/profiel/${p.id}` },
            el('div', null, el('strong', null, p.name || 'Naamloos'), el('div', { class: 'muted' }, `${fmt1(p.weightKg)} kg → ${fmt1(p.goalWeightKg)} kg`)),
            el('div', { class: 'list-value' }, `${fmt0(t.nutrients.kcal)} kcal`, el('span', { class: 'chevron' }, '›')),
          );
        }),
    el('a', { class: 'btn btn-primary', href: '#/profiel/nieuw' }, '+ Nieuw profiel'),
    el('p', { class: 'disclaimer' }, DISCLAIMER),
  );
}

export async function renderProfileEditor(root: HTMLElement, id: string): Promise<void> {
  const existing = id === 'nieuw' ? undefined : await getProfile(id);
  if (id !== 'nieuw' && !existing) {
    mount(root, header('Profiel', { back: '#/profielen' }), notice('error', 'Dit profiel bestaat niet (meer).'));
    return;
  }
  const draft: Profile = existing ? structuredClone(existing) : newProfile();
  const invalid = new Set<string>();

  const summary = el('div');
  const stickyTotal = el('div', { class: 'sticky-total', 'aria-live': 'polite' });
  const splitHint = el('p', { class: 'hint' });
  const saveButton = el('button', { class: 'btn btn-primary', type: 'submit' }, 'Opslaan');

  function update(): void {
    renderSummary(summary, draft);
    const rest = dailyTarget(draft);
    const gym = dailyTarget(draft, { gymDay: true });
    mount(
      stickyTotal,
      el('span', null, 'Dagdoel ', el('strong', null, `${fmt0(rest.nutrients.kcal)} kcal`)),
      el('span', { class: 'muted' }, `sportdag ${fmt0(gym.nutrients.kcal)}`),
      rest.lossTooFast || rest.carbsClamped ? el('span', { class: 'dev-rood' }, '⚠︎') : null,
    );
    const splitTotal = MEAL_TYPES.reduce((s, m) => s + draft.mealSplit[m], 0);
    const splitOk = Math.abs(splitTotal - 100) < 0.5;
    splitHint.textContent = splitOk ? 'Samen 100%.' : `Samen ${fmt1(splitTotal)}%. Dit moet 100% zijn.`;
    splitHint.classList.toggle('hint-error', !splitOk);
    if (splitOk) invalid.delete('mealSplit');
    else invalid.add('mealSplit');
    saveButton.disabled = invalid.size > 0;
  }

  /** A number field that writes into the draft while you type. */
  function numberField(
    key: string,
    label: string,
    value: number,
    set: (n: number) => void,
    o: { min: number; max: number; suffix?: string; decimals?: boolean; hint?: string },
  ): HTMLElement {
    const error = el('p', { class: 'hint hint-error', hidden: true }, `Kies een getal van ${fmt1(o.min)} tot ${fmt1(o.max)}.`);
    const input = el('input', {
      type: 'text',
      inputmode: o.decimals ? 'decimal' : 'numeric',
      autocomplete: 'off',
      value: fmtInput(value),
      'aria-label': label,
      oninput: () => {
        const n = parseNumber(input.value);
        const ok = n !== null && n >= o.min && n <= o.max;
        input.setAttribute('aria-invalid', String(!ok));
        error.hidden = ok;
        if (ok) {
          set(n);
          invalid.delete(key);
        } else {
          invalid.add(key);
        }
        update();
      },
    });
    return el(
      'label',
      { class: 'field' },
      el('span', { class: 'field-label' }, label),
      el('span', { class: 'input-wrap' }, input, o.suffix ? el('span', { class: 'suffix' }, o.suffix) : null),
      o.hint ? el('p', { class: 'hint' }, o.hint) : null,
      error,
    );
  }

  function listField(label: string, values: string[], set: (v: string[]) => void, placeholder: string): HTMLElement {
    const input = el('input', {
      type: 'text',
      autocomplete: 'off',
      value: values.join(', '),
      placeholder,
      'aria-label': label,
      oninput: () => set(parseList(input.value)),
    });
    return el('label', { class: 'field' }, el('span', { class: 'field-label' }, label), input);
  }

  const nameInput = el('input', {
    type: 'text',
    autocomplete: 'off',
    autocapitalize: 'words',
    value: draft.name,
    placeholder: 'Voornaam',
    'aria-label': 'Naam',
    oninput: () => {
      draft.name = nameInput.value.trim();
      if (draft.name) invalid.delete('name');
      else invalid.add('name');
      update();
    },
  });
  if (!draft.name) invalid.add('name');

  const sexControl = el(
    'div',
    { class: 'segmented', role: 'radiogroup', 'aria-label': 'Geslacht' },
    (['vrouw', 'man'] as Sex[]).map((sex) =>
      el(
        'label',
        null,
        el('input', {
          type: 'radio',
          name: 'sex',
          value: sex,
          checked: draft.sex === sex,
          onchange: () => {
            draft.sex = sex;
            update();
          },
        }),
        el('span', null, sex === 'vrouw' ? 'Vrouw' : 'Man'),
      ),
    ),
  );

  const activitySelect = el(
    'select',
    {
      'aria-label': 'Activiteit',
      onchange: () => {
        draft.activity = activitySelect.value as ActivityLevel;
        update();
      },
    },
    (Object.keys(ACTIVITY_LABELS) as ActivityLevel[]).map((level) =>
      el('option', { value: level, selected: draft.activity === level }, `${ACTIVITY_LABELS[level]} (×${String(ACTIVITY_FACTORS[level]).replace('.', ',')})`),
    ),
  );

  const form = el(
    'form',
    {
      class: 'stack',
      novalidate: true,
      onsubmit: async (event: Event) => {
        event.preventDefault();
        if (invalid.size > 0) return;
        await saveProfile(draft);
        toast('Profiel opgeslagen');
        location.hash = '#/profielen';
      },
    },
    card(
      el('h2', null, 'Over jou'),
      el('label', { class: 'field' }, el('span', { class: 'field-label' }, 'Naam'), nameInput),
      el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Geslacht'), sexControl),
      el(
        'div',
        { class: 'grid-2' },
        numberField('age', 'Leeftijd', draft.age, (n) => (draft.age = n), { min: 18, max: 100, suffix: 'jaar' }),
        numberField('height', 'Lengte', draft.heightCm, (n) => (draft.heightCm = n), { min: 120, max: 230, suffix: 'cm' }),
        numberField('weight', 'Gewicht', draft.weightKg, (n) => (draft.weightKg = n), { min: 35, max: 300, suffix: 'kg', decimals: true }),
        numberField('goal', 'Streefgewicht', draft.goalWeightKg, (n) => (draft.goalWeightKg = n), { min: 35, max: 300, suffix: 'kg', decimals: true }),
      ),
      el(
        'label',
        { class: 'field' },
        el('span', { class: 'field-label' }, 'Activiteit'),
        activitySelect,
        el('p', { class: 'hint' }, 'Kies je dagelijkse leven zonder sportschool. Een sportdag zet je apart aan met "Sportschool vandaag?".'),
      ),
    ),
    card(
      el('h2', null, 'Doel'),
      numberField('deficit', 'Tekort per dag', draft.deficitKcal, (n) => (draft.deficitKcal = n), {
        min: 0,
        max: 1500,
        suffix: 'kcal',
        hint: '500 kcal per dag is ongeveer een halve kilo per week.',
      }),
      el('div', { class: 'grid-2' },
        numberField('protein', 'Eiwit', draft.macros.proteinPerKgGoal, (n) => (draft.macros.proteinPerKgGoal = n), {
          min: 0.5, max: 3.5, suffix: 'g/kg', decimals: true, hint: 'per kg streefgewicht',
        }),
        numberField('fibre', 'Vezels', draft.macros.fibreGrams, (n) => (draft.macros.fibreGrams = n), {
          min: 0, max: 80, suffix: 'g', hint: 'per dag (advies 30–40)',
        }),
        numberField('fat', 'Vet', draft.macros.fatPercent, (n) => (draft.macros.fatPercent = n), {
          min: 10, max: 60, suffix: '%', hint: 'van de energie',
        }),
      ),
      el('p', { class: 'hint' }, 'Koolhydraten vullen de rest van de calorieën aan.'),
    ),
    card(
      el('h2', null, 'Verdeling over de dag'),
      el('div', { class: 'grid-2' },
        MEAL_TYPES.map((meal) =>
          numberField(`split-${meal}`, MEAL_LABELS[meal], draft.mealSplit[meal], (n) => (draft.mealSplit[meal] = n), {
            min: 0, max: 100, suffix: '%',
          }),
        ),
      ),
      splitHint,
    ),
    card(
      el('h2', null, 'Sportschooldag'),
      el('div', { class: 'grid-2' },
        numberField('gymBonus', 'Extra', draft.gym.bonusKcal, (n) => (draft.gym.bonusKcal = n), { min: 0, max: 1500, suffix: 'kcal' }),
        numberField('gymCarbs', 'Naar koolhydraten', draft.gym.carbPercent, (n) => (draft.gym.carbPercent = n), {
          min: 0, max: 100, suffix: '%', hint: 'de rest gaat naar eiwit',
        }),
      ),
    ),
    card(
      el('h2', null, 'Eten'),
      listField('Allergieën', draft.allergies, (v) => (draft.allergies = v), 'bijv. pinda, schaaldieren'),
      listField('Dieetwensen', draft.dietRestrictions, (v) => (draft.dietRestrictions = v), 'bijv. geen varkensvlees, vegetarisch'),
      listField('Lust ik niet', draft.dislikes, (v) => (draft.dislikes = v), 'bijv. koriander, spruitjes'),
      el('p', { class: 'hint' }, 'Scheid met komma’s. Recepten houden hier rekening mee.'),
    ),
    summary,
    saveButton,
    existing
      ? el(
          'button',
          {
            class: 'btn btn-danger',
            type: 'button',
            onclick: async () => {
              if (!confirm(`Profiel van ${existing.name} verwijderen? Dit kan niet ongedaan worden.`)) return;
              await deleteProfile(existing.id);
              toast('Profiel verwijderd');
              location.hash = '#/profielen';
            },
          },
          'Profiel verwijderen',
        )
      : null,
    el('p', { class: 'disclaimer' }, DISCLAIMER),
  );

  mount(root, header(existing ? existing.name : 'Nieuw profiel', { back: '#/profielen' }), stickyTotal, form);
  update();
}

function renderSummary(container: HTMLElement, profile: Profile): void {
  const rest = dailyTarget(profile);
  const gym = dailyTarget(profile, { gymDay: true });
  const meals = mealTargets(rest.nutrients, profile.mealSplit);
  mount(
    container,
    card(
      el('h2', null, 'Doelen per dag'),
      el('div', { class: 'summary-head' },
        el('div', null, el('div', { class: 'muted' }, 'Rustdag'), el('div', { class: 'big-number' }, `${fmt0(rest.nutrients.kcal)} kcal`)),
        el('div', { class: 'align-right' }, el('div', { class: 'muted' }, 'Sportdag'), el('div', { class: 'mid-number' }, `${fmt0(gym.nutrients.kcal)} kcal`)),
      ),
      targetTable(rest.nutrients),
      el('p', { class: 'muted small' },
        `Verbruik ≈ ${fmt0(rest.tdee)} kcal per dag (ruststofwisseling ${fmt0(rest.bmr)} kcal). `,
        `Verwacht verlies ≈ ${fmt1(rest.lossKgPerWeek)} kg per week.`,
      ),
      el('div', { class: 'meal-chips' },
        MEAL_TYPES.map((m) => el('span', { class: 'chip' }, `${MEAL_LABELS[m]} ${fmt0(meals[m].kcal)}`)),
      ),
      rest.minimumApplied
        ? notice('info', `Het doel is verhoogd naar het minimum van ${fmt0(rest.minimumKcal)} kcal per dag. Daardoor is het tekort kleiner dan ingesteld.`)
        : null,
      rest.lossTooFast
        ? notice('warn', `Dit is ${fmt1(rest.lossPercentPerWeek)}% van je gewicht per week: sneller dan de aangeraden 1%. Kies een kleiner tekort.`)
        : null,
      rest.carbsClamped
        ? notice('warn', 'Eiwit, vet en vezels gebruiken samen al alle calorieën: er blijft niets over voor koolhydraten. Verlaag eiwit of vet.')
        : null,
    ),
  );
}
