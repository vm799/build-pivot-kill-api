/**
 * Verdict Template System
 * 
 * Replaces Claude API calls for verdict generation.
 * 15-20 hand-crafted templates covering all score combinations.
 * 
 * Templates are matched by score ranges, with priority for specificity.
 */

export interface VerdictTemplate {
  id: string;
  viability_min: number;
  viability_max: number;
  fit_min: number;
  fit_max: number;
  fatigue_min: number;
  fatigue_max: number;
  verdict_type: 'BUILD' | 'PIVOT' | 'KILL';
  summary: string;
  why_this_verdict: string;
  warning_signs: string;
  next_steps: string;
  coaching_prompt: string; // For optional Claude personalization
  priority: number; // Higher = more specific
}

export interface GameScores {
  viability: number;
  fit: number;
  fatigue: number;
}

/**
 * System verdict templates covering all major score combinations
 */
export const VERDICT_TEMPLATES: VerdictTemplate[] = [
  // ============================================
  // BUILD TEMPLATES (Best case scenarios)
  // ============================================
  {
    id: 'build_best_case',
    viability_min: 7,
    viability_max: 10,
    fit_min: 7,
    fit_max: 10,
    fatigue_min: 0,
    fatigue_max: 2,
    verdict_type: 'BUILD',
    priority: 100,
    summary: 'Ideal conditions. You\'re ready to ship.',
    why_this_verdict: 'High viability + strong fit + low burnout risk. This is the green light. You have market validation signals, energy alignment, and realistic execution. Start building.',
    warning_signs: 'Watch for scope creep. The idea might be so appealing that you add too much too early.',
    next_steps:
      '• Ship an MVP this week\n' +
      '• Get 10 people to use it\n' +
      '• Measure one key metric\n' +
      '• Build in public (share progress)',
    coaching_prompt: 'The user scored high across the board. Their idea has strong product-market potential and fits their strengths. Emphasize shipping speed and user feedback loops.'
  },

  {
    id: 'build_good_with_energy',
    viability_min: 6,
    viability_max: 8,
    fit_min: 6,
    fit_max: 10,
    fatigue_min: 0,
    fatigue_max: 3,
    verdict_type: 'BUILD',
    priority: 90,
    summary: 'Strong fundamentals. You have the energy to pull this off.',
    why_this_verdict: 'Good viability, solid fit, and you\'re not burnt out. You understand your market and can commit the time. Build it.',
    warning_signs: 'Sustainability: Make sure the idea stays interesting. Boredom can kill momentum.',
    next_steps:
      '• Define your 30-day success metric\n' +
      '• Identify 5 early users to talk to\n' +
      '• Build the smallest lovable product\n' +
      '• Create a weekly check-in cadence',
    coaching_prompt: 'The user shows solid viability and fit with reasonable fatigue. Frame this as a sustainable path, not a sprint. Focus on customer discovery.'
  },

  {
    id: 'build_high_viability_accepting_fatigue',
    viability_min: 8,
    viability_max: 10,
    fit_min: 5,
    fit_max: 7,
    fatigue_min: 3,
    fatigue_max: 5,
    verdict_type: 'BUILD',
    priority: 85,
    summary: 'The market is there. You\'ll need to manage your energy.',
    why_this_verdict: 'Viability is strong—the market wants this. Even though fit isn\'t perfect and you\'re tired, the opportunity is real. Build it, but budget recovery time.',
    warning_signs: 'Fatigue creep. Without rest, you\'ll burn out. Schedule mandatory breaks.',
    next_steps:
      '• Build in 1-2 week sprints + recovery weeks\n' +
      '• Delegate or reduce scope on low-fit tasks\n' +
      '• Ship before you\'re "ready"\n' +
      '• Get customer feedback to stay motivated',
    coaching_prompt: 'User has high market validation but is feeling some fatigue. Reframe this as validation—the market knows what it wants. Guide them to sustainable execution.'
  },

  // ============================================
  // PIVOT TEMPLATES (Time for course correction)
  // ============================================
  {
    id: 'pivot_timing_issue',
    viability_min: 6,
    viability_max: 8,
    fit_min: 2,
    fit_max: 4,
    fatigue_min: 4,
    fatigue_max: 10,
    verdict_type: 'PIVOT',
    priority: 95,
    summary: 'The idea is good. You\'re not the right fit right now.',
    why_this_verdict: 'Decent market opportunity (viability), but it doesn\'t align with your strengths (fit), and you\'re burnt out (fatigue). Don\'t kill the idea—pivot. Maybe it\'s a team project, or you\'re the wrong person to lead it.',
    warning_signs: 'If you force it, you\'ll quit. Misalignment + fatigue = burnout.',
    next_steps:
      '• Pause for 1-2 weeks (clear your head)\n' +
      '• Find a co-founder who loves this idea\n' +
      '• Identify your strongest skill in this space\n' +
      '• Redesign your role to play to strengths',
    coaching_prompt: 'The market signal is there, but the user is misaligned. Frame PIVOT as a choice to restructure, not a failure. Who else could lead this?'
  },

  {
    id: 'pivot_market_needs_work',
    viability_min: 4,
    viability_max: 6,
    fit_min: 6,
    fit_max: 9,
    fatigue_min: 0,
    fatigue_max: 3,
    verdict_type: 'PIVOT',
    priority: 90,
    summary: 'You\'re the right person. The market signal is weak.',
    why_this_verdict: 'You fit this project perfectly and you\'re not burnt out. But viability is uncertain—the market isn\'t screaming for this. Pivot toward stronger customer need.',
    warning_signs: 'Over-confidence. Just because you\'re good at something doesn\'t mean people want it.',
    next_steps:
      '• Interview 10 potential users\n' +
      '• Test one core assumption with $100\n' +
      '• Find the strongest variant of this idea\n' +
      '• Validate before you scale',
    coaching_prompt: 'The user has strong fit but uncertain market validation. Shift to discovery mode. What are customers actually asking for? How does this solve a real pain?'
  },

  {
    id: 'pivot_everything_moderate',
    viability_min: 4,
    viability_max: 6,
    fit_min: 4,
    fit_max: 6,
    fatigue_min: 3,
    fatigue_max: 6,
    verdict_type: 'PIVOT',
    priority: 85,
    summary: 'Everything is in the middle. You need clarity.',
    why_this_verdict: 'Nothing is obviously bad, but nothing is obviously good. Viability is uncertain, fit is okay, fatigue is present. This is a "maybe" on all fronts. Keep exploring.',
    warning_signs: 'You could waste 6 months on this without clarity. Don\'t commit fully yet.',
    next_steps:
      '• Spend 2 weeks on rapid user interviews\n' +
      '• Build a tiny prototype (weekend project)\n' +
      '• Get feedback from 5 people you trust\n' +
      '• Decide: double down, pivot, or kill',
    coaching_prompt: 'The user is uncertain across the board. Frame this as a test phase, not a commitment. What\'s the smallest thing to validate your biggest assumption?'
  },

  {
    id: 'pivot_high_risk_moderate_scores',
    viability_min: 3,
    viability_max: 5,
    fit_min: 5,
    fit_max: 7,
    fatigue_min: 5,
    fatigue_max: 10,
    verdict_type: 'PIVOT',
    priority: 80,
    summary: 'Risky + tiring. Find a better angle.',
    why_this_verdict: 'You\'re built for this kind of work (fit), but the market signal is weak (viability) and you\'re exhausted (fatigue). Pivot to a safer version or take a break and come back.',
    warning_signs: 'Fatigue + low viability = high failure risk. You\'re carrying extra weight.',
    next_steps:
      '• Take 1 week completely off\n' +
      '• Brain dump: what would excite you again?\n' +
      '• Find a low-cost way to test a new angle\n' +
      '• Consider an adjacent idea with same fit',
    coaching_prompt: 'The user is tired and uncertain. Rest is important. When they come back, help them find the adjacent idea they\'re excited about.'
  },

  // ============================================
  // KILL TEMPLATES (Wrong idea, wrong person, or both)
  // ============================================
  {
    id: 'kill_idea_problem',
    viability_min: 0,
    viability_max: 2,
    fit_min: 6,
    fit_max: 10,
    fatigue_min: 0,
    fatigue_max: 10,
    verdict_type: 'KILL',
    priority: 95,
    summary: 'You\'re the right person. The idea isn\'t right.',
    why_this_verdict: 'Low viability means the market doesn\'t want this, or you\'re solving the wrong problem. You fit the work, but fit doesn\'t matter if the idea has no legs. Kill it and find a better problem.',
    warning_signs: 'Hoping doesn\'t count. If viability is this low, you\'ve already heard "no" from the market.',
    next_steps:
      '• Extract 1-2 learnings from this idea\n' +
      '• List 5 problems your best customers face\n' +
      '• Pick the one only YOU can solve\n' +
      '• Test it with 3 customers this week',
    coaching_prompt: 'The user has the skills but backed the wrong horse. Reframe this as market feedback, not personal failure. What adjacent problem gets you excited?'
  },

  {
    id: 'kill_fit_problem',
    viability_min: 5,
    viability_max: 10,
    fit_min: 0,
    fit_max: 2,
    fatigue_min: 0,
    fatigue_max: 3,
    verdict_type: 'KILL',
    priority: 93,
    summary: 'Good market. Wrong person. Kill it.',
    why_this_verdict: 'The market wants this, but you\'re the wrong founder for it. Your skills don\'t match. Your interests don\'t match. Even if you shipped, you\'d be miserable. Kill it.',
    warning_signs: 'Forcing a misfit will tank your motivation. You\'ll quit before launch.',
    next_steps:
      '• Tell someone else about this idea (maybe they\'ll build it)\n' +
      '• Reflect: what DID excite you about starting?\n' +
      '• List ideas that match YOUR strengths\n' +
      '• Pick one that doesn\'t feel like work',
    coaching_prompt: 'The market is calling, but the user isn\'t the right founder. Honor that. The best founders build what they\'re obsessed with.'
  },

  {
    id: 'kill_everything_low',
    viability_min: 0,
    viability_max: 3,
    fit_min: 0,
    fit_max: 3,
    fatigue_min: 5,
    fatigue_max: 10,
    verdict_type: 'KILL',
    priority: 100,
    summary: 'Nothing about this works. Let it go.',
    why_this_verdict: 'Low viability (market doesn\'t want it), poor fit (you\'re not built for it), high fatigue (you\'re burnt out). This trifecta means abort. No amount of willpower fixes this.',
    warning_signs: 'Every signal says stop. Continuing costs you time and energy.',
    next_steps:
      '• Shut it down this week\n' +
      '• Take a real vacation (1-2 weeks)\n' +
      '• Write down what you learned\n' +
      '• Start something new that excites you',
    coaching_prompt: 'All three dimensions are weak. The user is burnt out on a bad idea with no market. Time to reset. Help them process this as iteration, not failure.'
  },

  {
    id: 'kill_exhaustion',
    viability_min: 3,
    viability_max: 5,
    fit_min: 2,
    fit_max: 4,
    fatigue_min: 7,
    fatigue_max: 10,
    verdict_type: 'KILL',
    priority: 90,
    summary: 'You\'re burnt out. This idea isn\'t worth it.',
    why_this_verdict: 'Fatigue is high, and viability + fit aren\'t compelling enough to justify the cost. You\'re tired on a questionable bet. Walk away.',
    warning_signs: 'Burnout kills startups faster than bad ideas. Rest is non-negotiable.',
    next_steps:
      '• Stop working on this today\n' +
      '• Sleep 8+ hours for 2 weeks\n' +
      '• Do something that feels easy and joyful\n' +
      '• Once recovered, decide on next move',
    coaching_prompt: 'The user is exhausted. Fatigue at this level overrides everything else. Help them give themselves permission to rest.'
  },

  {
    id: 'kill_poor_fit_decent_viability',
    viability_min: 6,
    viability_max: 8,
    fit_min: 0,
    fit_max: 1,
    fatigue_min: 4,
    fatigue_max: 10,
    verdict_type: 'KILL',
    priority: 88,
    summary: 'Market opportunity, but you\'re the wrong founder.',
    why_this_verdict: 'Yes, the market wants this, but you hate this kind of work. Adding fatigue on top seals it. You\'d be building something you don\'t believe in, exhausted. Kill it.',
    warning_signs: 'You\'ll eventually quit, likely after 6+ months of wasted time.',
    next_steps:
      '• Publicly pass on this idea (let someone else find it)\n' +
      '• Identify what DID appeal to you\n' +
      '• Find an idea that plays to your superpowers\n' +
      '• Make sure it\'s something you\'d build even with no money',
    coaching_prompt: 'Strong market, weak founder-idea fit. This is a pass. Help the user see this as wisdom, not weakness.'
  },
];

/**
 * Find the best matching template for given scores
 * Uses priority to prefer specific matches over generic ones
 */
export function findBestTemplate(scores: GameScores): VerdictTemplate | null {
  const matches = VERDICT_TEMPLATES.filter(template =>
    scores.viability >= template.viability_min &&
    scores.viability <= template.viability_max &&
    scores.fit >= template.fit_min &&
    scores.fit <= template.fit_max &&
    scores.fatigue >= template.fatigue_min &&
    scores.fatigue <= template.fatigue_max
  );

  if (matches.length === 0) {
    return null;
  }

  // Sort by priority (highest first) to get most specific match
  return matches.sort((a, b) => b.priority - a.priority)[0];
}

/**
 * Format a template as readable text
 */
export function formatTemplate(template: VerdictTemplate): string {
  const verdictEmoji = {
    BUILD: '🟢',
    PIVOT: '🟡',
    KILL: '🔴',
  }[template.verdict_type];

  return (
    `${verdictEmoji} *VERDICT: ${template.verdict_type}*\n\n` +
    `*${template.summary}*\n\n` +
    `*Why:*\n${template.why_this_verdict}\n\n` +
    `*⚠️ Watch for:*\n${template.warning_signs}\n\n` +
    `*Next 7 days:*\n${template.next_steps}`
  );
}

/**
 * Get the coaching prompt for Claude personalization (optional, Phase 1b)
 */
export function getCoachingPrompt(template: VerdictTemplate, idea: string, scores: GameScores): string {
  return (
    `You are a startup coach helping someone who just took a decision-making game.\n\n` +
    `Their idea: "${idea}"\n` +
    `Scores: Viability ${scores.viability}/10, Fit ${scores.fit}/10, Fatigue ${scores.fatigue}/10\n` +
    `Verdict: ${template.verdict_type}\n\n` +
    `Template guidance: ${template.coaching_prompt}\n\n` +
    `Given this context, create a personalized 7-day action plan (max 150 words):\n` +
    `1. Why their specific situation calls for this verdict\n` +
    `2. 3-5 concrete next steps tailored to their idea\n` +
    `3. One thing to stop doing immediately\n\n` +
    `Be honest, direct, and actionable. No fluff.`
  );
}
