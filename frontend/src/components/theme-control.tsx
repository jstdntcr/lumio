import { useTranslation } from 'react-i18next';
import { changeTheme, useTheme, type Theme } from '@/theme';
import { Select } from './ui/select';
import { Sun, Moon, Monitor } from 'lucide-react';

export function ThemeControl() {
  const { t } = useTranslation();
  const theme = useTheme((state) => state.theme);

  return (
    <Select
      aria-label={t('theme.label')}
      icon={
        theme === 'dark' ? (
          <Moon aria-hidden className="size-5" />
        ) : theme === 'light' ? (
          <Sun aria-hidden className="size-5" />
        ) : (
          <Monitor aria-hidden className="size-5" />
        )
      }
      value={theme}
      onValueChange={(value) => changeTheme(value as Theme)}
      options={[
        { value: 'system', label: t('theme.system') },
        { value: 'light', label: t('theme.light') },
        { value: 'dark', label: t('theme.dark') },
      ]}
      className="min-h-11 gap-2 px-3 py-2 text-sm font-semibold"
    />
  );
}
