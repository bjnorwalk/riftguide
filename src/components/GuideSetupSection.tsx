import type { getSourceCheckedBuild } from '../data/sourceBuilds';
import type { Champion, Role, Rune, SummonerSpell } from '../types';
import { cleanDescription, findByName, normalizeName } from '../utils/format';
import {
  createGeneratedSetup,
  createRuneAlternatives,
  createSetupQuality,
  createSummonerAlternatives
} from '../utils/setupHelpers';

export function GuideSetup({
  champion,
  role,
  build,
  summonerSpells,
  runes
}: {
  champion: Champion;
  role: Role;
  build?: NonNullable<ReturnType<typeof getSourceCheckedBuild>>;
  summonerSpells: SummonerSpell[];
  runes: Rune[];
}) {
  const setup = build ?? createGeneratedSetup(champion, role);
  const spells = setup.summonerSpells.map((name) => findByName(summonerSpells, name));
  const selectedRuneNames = [...setup.runes.primary, ...setup.runes.secondary];
  const setupQuality = createSetupQuality(champion, role, Boolean(build));
  const spellAlternatives = createSummonerAlternatives(role, setup.summonerSpells);
  const runeAlternatives = createRuneAlternatives(champion, role, setup.runes.primary[0]);

  return (
    <section className="guide-setup">
      <div className="setup-column">
        <p className="eyebrow">Summoner Spells</p>
        <h2>{build ? 'Source-checked spells' : 'Generated spells'}</h2>
        <div className="setup-status-row">
          <span className={build ? 'verified' : 'generated'}>{setupQuality.status}</span>
          <strong>{setupQuality.confidence}% confidence</strong>
        </div>
        <div className="spell-row">
          {spells.map((spell, index) =>
            spell ? (
              <article className="spell-card" key={spell.id}>
                <img src={spell.image} alt="" />
                <div>
                  <h3>{spell.name}</h3>
                  <p>{cleanDescription(spell.description)}</p>
                </div>
              </article>
            ) : (
              <article className="spell-card missing-inline" key={`${setup.summonerSpells[index]}-${index}`}>
                {setup.summonerSpells[index]}
              </article>
            )
          )}
        </div>
        <div className="setup-advice">
          {setupQuality.spellNotes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
        <div className="swap-grid">
          {spellAlternatives.map((option) => (
            <article key={option.name}>
              <strong>{option.name}</strong>
              <span>{option.when}</span>
            </article>
          ))}
        </div>
      </div>
      <div className="setup-column">
        <p className="eyebrow">Runes</p>
        <h2>{build ? 'Source-checked rune page' : 'Generated rune page'}</h2>
        <div className="setup-status-row">
          <span className={build ? 'verified' : 'generated'}>{build ? 'Verified page' : 'Needs source review'}</span>
          <strong>{setup.runes.primary[0]}</strong>
        </div>
        <div className="rune-page">
          <RuneTree title={setup.runes.primaryTree} runes={runes} selectedNames={selectedRuneNames} />
          <RuneTree title={setup.runes.secondaryTree} runes={runes} selectedNames={selectedRuneNames} />
          <div className="shard-row">
            {setup.runes.shards.map((shard) => (
              <span key={shard}>{shard}</span>
            ))}
          </div>
        </div>
        <div className="setup-advice rune-advice">
          {setupQuality.runeNotes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
        <div className="swap-grid rune-swaps">
          {runeAlternatives.map((option) => (
            <article key={option.name}>
              <strong>{option.name}</strong>
              <span>{option.when}</span>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function RuneTree({ title, runes, selectedNames }: { title: string; runes: Rune[]; selectedNames: string[] }) {
  const treeRunes = runes.filter((rune) => rune.treeName === title);
  const slots = [0, 1, 2, 3].map((slotIndex) => treeRunes.filter((rune) => rune.slotIndex === slotIndex));
  const selected = new Set(selectedNames.map(normalizeName));

  return (
    <div className="rune-tree">
      <h3>{title}</h3>
      <div className="rune-board">
        {slots.map((slot, slotIndex) => (
          <div className="rune-slot" key={`${title}-${slotIndex}`}>
            {slot.map((rune) => {
              const isSelected = selected.has(normalizeName(rune.name));
              return (
                <div className={`rune-node ${isSelected ? 'selected' : ''}`} key={rune.id} title={rune.name}>
                  <img src={rune.icon} alt="" />
                  <span>{rune.name}</span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
