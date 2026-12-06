export const demoAccounts = [
  { role: 'student', label: 'Ученик', email: 'm.kozlov@example.com' },
  { role: 'tutor', label: 'Репетитор', email: 'a.petrova@lumio.app' },
  { role: 'parent', label: 'Родитель', email: 'parent@lumio.app' },
  { role: 'admin', label: 'Администратор', email: 'admin@lumio.app' },
] as const;

export const demoPassword = 'password123';

export const demoLoginEnabled = import.meta.env.DEV || import.meta.env.VITE_DEMO_LOGIN === 'true';
