export const MOCK_BRAINS = [
  { id: 'brain-alpha-001', name: 'Main Knowledge Base' },
  { id: 'brain-beta-002', name: 'Project Archives' },
  { id: 'brain-gamma-003', name: 'Personal Knowledge Graph' },
  { id: 'brain-delta-004', name: 'Engineering Specs 2026' },
];

export const MOCK_DATA_THOUGHTS_A = [
  {
    sourceThought: {
      id: 'th-a-101',
      name: 'Artificial Intelligence',
      cleanedUpName: 'Artificial Intelligence',
      label: 'Core Tech',
    },
    note: '# AI Notes\nOverview of neural networks and transformer architecture.',
    parents: [{ id: 'p-1', name: 'Computer Science', cleanedUpName: 'Computer Science' }],
    children: [{ id: 'c-1', name: 'LLMs', cleanedUpName: 'LLMs' }],
    jumps: [{ id: 'j-1', name: 'Ethics in Tech', cleanedUpName: 'Ethics in Tech' }],
    siblings: [{ id: 's-1', name: 'Robotics', cleanedUpName: 'Robotics' }],
    attachments: [{ id: 'att-1', name: 'ai_roadmap_2026.pdf', size: '2.4 MB' }],
  },
  {
    sourceThought: {
      id: 'th-a-102',
      name: 'Design System',
      cleanedUpName: 'Design System',
      label: 'UX Strategy',
    },
    note: 'Tokens, color palettes, and standard component specs.',
    parents: [{ id: 'p-2', name: 'Frontend Guidelines', cleanedUpName: 'Frontend Guidelines' }],
    children: [],
    jumps: [],
    siblings: [],
    attachments: [{ id: 'att-2', name: 'figma_tokens.json', size: '142 KB' }],
  },
  {
    sourceThought: {
      id: 'th-a-103',
      name: 'Quarterly Goals Q3',
      cleanedUpName: 'Quarterly Goals Q3',
      label: 'Operations',
    },
    note: 'Target OKRs for Q3 product delivery.',
    parents: [],
    children: [],
    jumps: [],
    siblings: [],
    attachments: [],
  },
  {
    sourceThought: {
      id: 'th-a-104',
      name: 'API Architecture',
      cleanedUpName: 'API Architecture',
      label: 'Backend',
    },
    note: 'RESTful and GraphQL service specs.',
    parents: [{ id: 'p-3', name: 'Microservices', cleanedUpName: 'Microservices' }],
    children: [],
    jumps: [],
    siblings: [],
    attachments: [{ id: 'att-3', name: 'openapi.yaml', size: '88 KB' }],
  },
];

export const MOCK_DATA_THOUGHTS_B = [
  {
    sourceThought: {
      id: 'th-b-201',
      name: 'Artificial Intelligence',
      cleanedUpName: 'Artificial Intelligence',
      label: 'Core Tech',
    },
    note: '# AI Notes\nOverview of neural networks and transformer architecture.',
    parents: [{ id: 'p-b-1', name: 'Computer Science', cleanedUpName: 'Computer Science' }],
    children: [{ id: 'c-b-1', name: 'LLMs', cleanedUpName: 'LLMs' }],
    jumps: [{ id: 'j-b-1', name: 'Ethics in Tech', cleanedUpName: 'Ethics in Tech' }],
    siblings: [{ id: 's-b-1', name: 'Robotics', cleanedUpName: 'Robotics' }],
    attachments: [{ id: 'att-b-1', name: 'ai_roadmap_2026.pdf', size: '2.4 MB' }],
  },
  {
    sourceThought: {
      id: 'th-b-202',
      name: 'Design System',
      cleanedUpName: 'Design System',
      label: 'UX Strategy',
    },
    note: 'Legacy Figma link notes.',
    parents: [{ id: 'p-2', name: 'Frontend Guidelines', cleanedUpName: 'Frontend Guidelines' }],
    children: [],
    jumps: [],
    siblings: [],
    attachments: [{ id: 'att-2', name: 'figma_tokens.json', size: '142 KB' }],
  },
  {
    sourceThought: {
      id: 'th-b-203',
      name: 'Quarterly Goals Q3',
      cleanedUpName: 'Quarterly Goals Q3',
      label: 'Planning',
    },
    note: 'Target OKRs for Q3 product delivery.',
    parents: [],
    children: [],
    jumps: [],
    siblings: [],
    attachments: [],
  },
  {
    sourceThought: {
      id: 'th-b-204',
      name: 'API Architecture',
      cleanedUpName: 'API Architecture',
      label: 'Backend',
    },
    note: 'RESTful and GraphQL service specs.',
    parents: [],
    children: [],
    jumps: [],
    siblings: [],
    attachments: [],
  },
];
