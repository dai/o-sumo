import { useTranslation } from 'react-i18next';

export default function GlobalNoticeBanner() {
  const { t } = useTranslation('common');

  return (
    <div className="global-notice-banner" role="status" aria-live="polite">
      <span>{t('global.noticeOfficialLaunch')}</span>
    </div>
  );
}
