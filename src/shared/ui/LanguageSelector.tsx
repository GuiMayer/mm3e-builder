interface Language {
  id: string;
  label: string;
}

interface LanguageSelectorProps {
  language: string;
  onLanguageChange: (lang: string) => void;
  languages: Language[];
  label?: string;
}

export function LanguageSelector({ language, onLanguageChange, languages, label }: LanguageSelectorProps) {
  return (
    <div className="cfg-choices" role="group" aria-label={label}>
      {languages.map((lang) => (
        <button
          type="button"
          key={lang.id}
          lang={lang.id}
          aria-pressed={language === lang.id}
          onClick={() => onLanguageChange(lang.id)}
        >
          {lang.label}
        </button>
      ))}
    </div>
  );
}
