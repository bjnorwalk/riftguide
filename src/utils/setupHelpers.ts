import { championProfiles } from '../data/profiles';
import type { getChampionAggregateStats } from '../data/sampleStats';
import type { SourceCheckedBuild } from '../data/sourceBuilds';
import type { Champion, Role } from '../types';
import { normalizeName } from './format';

export function defaultSummonerNames(champion: Champion, role: Role) {
  if (role === 'Jungle') return ['Flash', 'Smite'];
  if (role === 'ADC') return ['Flash', 'Barrier'];
  if (role === 'Top') return ['Flash', champion.tags.includes('Assassin') ? 'Ignite' : 'Teleport'];
  if (role === 'Support') return ['Flash', champion.tags.includes('Tank') ? 'Ignite' : 'Exhaust'];
  return ['Flash', champion.tags.includes('Assassin') ? 'Ignite' : 'Teleport'];
}

export function createSummonerAlternatives(role: Role, selected: string[]) {
  const selectedSet = new Set(selected);
  const options = [
    { name: 'Teleport', when: 'Macro, scaling lanes, or side-lane pressure.' },
    { name: 'Ignite', when: 'Kill pressure, anti-heal, and snowball lanes.' },
    { name: 'Barrier', when: 'Burst lanes or fragile carries into assassins.' },
    { name: 'Exhaust', when: 'Duelists, fed divers, and all-in bot lanes.' },
    { name: 'Cleanse', when: 'Point-and-click CC or heavy lockdown drafts.' },
    { name: 'Ghost', when: 'Extended fights, chase, and immobile bruisers.' }
  ].filter((option) => !selectedSet.has(option.name));
  if (role === 'Jungle') return [{ name: 'Smite locked', when: 'Jungle must keep Smite; swap only the second spell.' }, ...options.slice(0, 2)];
  return options.slice(0, 3);
}

export function createRuneAlternatives(champion: Champion, role: Role, keystone: string) {
  const options = [
    { name: 'First Strike', when: 'Poke or burst champions that can reliably hit first.' },
    { name: 'Fleet Footwork', when: 'Hard lanes where sustain and spacing matter more than damage.' },
    { name: 'Conqueror', when: 'Extended fights and bruiser skirmishes.' },
    { name: 'Phase Rush', when: 'Kiting, disengage, or avoiding jungle pressure.' },
    { name: 'Aftershock', when: 'Engage supports and tanks that commit with CC.' },
    { name: 'Summon Aery', when: 'Enchanters and poke lanes that constantly trade.' }
  ].filter((option) => normalizeName(option.name) !== normalizeName(keystone));
  if (role === 'Support' || champion.tags.includes('Support')) return options.filter((option) => ['Aftershock', 'Summon Aery', 'Glacial Augment'].includes(option.name)).slice(0, 3);
  if (champion.tags.includes('Marksman')) return options.filter((option) => ['Fleet Footwork', 'First Strike', 'Phase Rush'].includes(option.name)).slice(0, 3);
  if (champion.tags.includes('Tank')) return options.filter((option) => ['Aftershock', 'Phase Rush', 'Conqueror'].includes(option.name)).slice(0, 3);
  return options.slice(0, 3);
}

export function createSetupQuality(champion: Champion, role: Role, verified: boolean) {
  const confidence = verified ? 92 : championProfiles.some((profile) => profile.championId === champion.id) ? 72 : 58;
  return {
    confidence,
    status: verified ? 'Source checked' : 'Generated fallback',
    spellNotes: [
      verified ? 'Spells were copied from a source-checked build entry.' : 'Spells are generated from role and champion tags until this champion is source reviewed.',
      role === 'Jungle' ? 'Smite is required for jungle; only swap the non-Smite spell.' : 'Swap the second spell based on matchup pressure: Teleport for macro, Ignite for kill pressure, Barrier/Exhaust for burst.'
    ],
    runeNotes: [
      verified ? 'Rune tree, selected runes, and shards are verified in the source build file.' : 'Rune board shows the full tree with generated selections highlighted so gaps are visible.',
      `Current default keystone is tuned for ${champion.tags.join('/')} ${role}; source review should confirm this against U.GG, OP.GG, Mobalytics, or MetaSRC.`
    ]
  };
}

export function createGeneratedSetup(champion: Champion, role: Role): Pick<SourceCheckedBuild, 'summonerSpells' | 'runes'> {
  const isJungle = role === 'Jungle';
  const isSupport = role === 'Support';
  const isMarksman = champion.tags.includes('Marksman');
  const isTank = champion.tags.includes('Tank');
  const isMage = champion.tags.includes('Mage');
  const isAssassin = champion.tags.includes('Assassin');
  const secondarySpell = isJungle ? 'Smite' : isMarksman ? 'Barrier' : isMage ? 'Teleport' : isSupport ? 'Ignite' : 'Teleport';

  if (isJungle) {
    return {
      summonerSpells: ['Flash', secondarySpell],
      runes: {
        primaryTree: 'Precision',
        primary: ['Conqueror', 'Triumph', 'Legend: Haste', 'Last Stand'],
        secondaryTree: 'Inspiration',
        secondary: ['Magical Footwear', 'Cosmic Insight'],
        shards: ['Attack Speed', 'Adaptive Force', 'Health Scaling']
      }
    };
  }

  if (isMarksman) {
    return {
      summonerSpells: ['Flash', secondarySpell],
      runes: {
        primaryTree: 'Precision',
        primary: ['Lethal Tempo', 'Presence of Mind', 'Legend: Bloodline', 'Coup de Grace'],
        secondaryTree: 'Sorcery',
        secondary: ['Absolute Focus', 'Gathering Storm'],
        shards: ['Attack Speed', 'Adaptive Force', 'Health Scaling']
      }
    };
  }

  if (isTank || isSupport) {
    return {
      summonerSpells: ['Flash', secondarySpell],
      runes: {
        primaryTree: 'Resolve',
        primary: ['Grasp of the Undying', 'Demolish', 'Second Wind', 'Overgrowth'],
        secondaryTree: 'Inspiration',
        secondary: ['Magical Footwear', 'Cosmic Insight'],
        shards: ['Attack Speed', 'Health Scaling', 'Health Scaling']
      }
    };
  }

  return {
    summonerSpells: ['Flash', secondarySpell],
    runes: {
      primaryTree: isAssassin ? 'Domination' : 'Sorcery',
      primary: isAssassin ? ['Electrocute', 'Sudden Impact', 'Grisly Mementos', 'Treasure Hunter'] : ['Arcane Comet', 'Manaflow Band', 'Transcendence', 'Scorch'],
      secondaryTree: isMage ? 'Inspiration' : 'Precision',
      secondary: isMage ? ['Magical Footwear', 'Cosmic Insight'] : ['Triumph', 'Coup de Grace'],
      shards: ['Adaptive Force', 'Adaptive Force', 'Health Scaling']
    }
  };
}

export function createTierScore(stats: ReturnType<typeof getChampionAggregateStats>) {
  return Math.round(stats.winRate * 2.7 + stats.pickRate * 1.15 - stats.banRate * 0.22 + Math.min(18, stats.games / 12000));
}

export function tierFromScore(score: number) {
  if (score >= 166) return 'S+';
  if (score >= 158) return 'S';
  if (score >= 148) return 'A';
  if (score >= 138) return 'B';
  return 'C';
}
