import { Mail } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function FeedbackLink({ onClick }: { onClick?: () => void }) {
  const { t } = useTranslation();
  const subject = encodeURIComponent('Feedback — M&M 3e Builder');
  const body = encodeURIComponent(`${t('feedback.version', { version: __APP_VERSION__ })}\r\n\r\n`);
  return <a className="feedback-link" href={`mailto:gui.mayer.ds@gmail.com?subject=${subject}&body=${body}`}
    target="_blank" rel="noopener" onClick={onClick}>
    <Mail size={15} aria-hidden="true" />
    {t('feedback.send')}
  </a>;
}

export function SettingsFeedbackFooter() {
  return <footer className="settings-feedback-footer">
    <span className="field-description">v{__APP_VERSION__}</span>
    <FeedbackLink />
  </footer>;
}
