/** Word lists for the writing checks. English only. */

export const ACTION_VERBS: Record<string, string[]> = {
  'Built or created': ['Built', 'Designed', 'Developed', 'Created', 'Produced', 'Launched', 'Established', 'Drafted'],
  Led: ['Led', 'Directed', 'Coordinated', 'Supervised', 'Mentored', 'Chaired', 'Organised', 'Managed'],
  Improved: [
    'Improved',
    'Reduced',
    'Increased',
    'Simplified',
    'Streamlined',
    'Strengthened',
    'Restructured',
    'Accelerated',
  ],
  Analysed: ['Analysed', 'Evaluated', 'Measured', 'Investigated', 'Tested', 'Audited', 'Modelled', 'Forecast'],
  Communicated: ['Presented', 'Negotiated', 'Wrote', 'Advised', 'Trained', 'Documented', 'Taught', 'Persuaded'],
  Delivered: ['Delivered', 'Completed', 'Implemented', 'Resolved', 'Maintained', 'Supported', 'Processed', 'Secured'],
};

/** Openings that describe a duty rather than an action. */
export const WEAK_OPENINGS = [
  'responsible for',
  'duties included',
  'tasked with',
  'worked on',
  'helped with',
  'helped to',
  'assisted with',
  'assisted in',
  'involved in',
  'participated in',
  'in charge of',
];

export const WORDY: Record<string, string> = {
  'in order to': 'to',
  'due to the fact that': 'because',
  'for the purpose of': 'for',
  'with regard to': 'about',
  'in the event that': 'if',
  'at this point in time': 'now',
  'a large number of': 'many',
  'a wide range of': 'many',
  'a variety of': 'several',
  'on a daily basis': 'daily',
  'on a weekly basis': 'weekly',
  'on a regular basis': 'regularly',
  'was able to': '(state the action)',
  'successfully completed': 'completed',
  utilized: 'used',
  utilised: 'used',
  utilizing: 'using',
  utilising: 'using',
  'as well as': 'and',
};

export const STOP_WORDS = new Set(
  `a about above across after all also although am an and any are as at be because been before being between both but by
  can could day days did do does doing during each either etc few for from full further get good great had has have having
  he her here him his how i if in including into is it its itself job join just key like ll looking make many may me
  might more most must my need new no nor not of off on once one only or other our ours out over own part per please
  plus position preferred provide re required requirements responsibilities role s same she should similar so some
  strong such t team than that the their them then there these they this those through time to too under until up us use
  used using ve very via want was we well were what when where which while who whom why will with within without work
  working would year years you your yours able ability across candidate candidates company experience experienced skills
  skill knowledge excellent ideal ideally understanding environment opportunity apply benefits salary offer offers
  help based ensure successful people world every minimum least bonus nice best high level`.split(/\s+/),
);
