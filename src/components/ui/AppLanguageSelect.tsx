import { APP_LANGUAGES, languageMetadata, isAppLanguage, type AppLanguage } from '@/shared/languages';

type Props = {
  value: AppLanguage;
  onChange: (language: AppLanguage) => void;
  className: string;
  disabled?: boolean;
};

export function AppLanguageSelect({ value, onChange, className, disabled }: Props) {
  return (
    <select
      className={className}
      value={value}
      disabled={disabled}
      onChange={(event) => {
        const language = event.currentTarget.value;
        if (isAppLanguage(language)) onChange(language);
      }}
    >
      {APP_LANGUAGES.map((language) => (
        <option key={language} value={language} lang={language}>
          {languageMetadata[language].name}
        </option>
      ))}
    </select>
  );
}
