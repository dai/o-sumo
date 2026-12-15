import { useTranslation } from 'react-i18next';
import HomeLink from '../components/HomeLink';
import { contactUrl, englishSections, privacyProviders, privacySections } from '../lib/privacy-content';
import './page.css';

function SectionList({ sections }: { sections: typeof privacySections }) {
  return sections.map((section) => (
    <section className="privacy-section" key={section.id} aria-labelledby={`privacy-${section.id}-heading`}>
      <h2 id={`privacy-${section.id}-heading`} className="privacy-section-heading">{section.title}</h2>
      {section.paragraphs.map((paragraph) => <p className="privacy-text" key={paragraph}>{paragraph}</p>)}
    </section>
  ));
}

export default function PrivacyPage() {
  const { t } = useTranslation('common');

  return (
    <div className="privacy-page">
      <header className="privacy-header">
        <div className="site-header-top-row">
          <nav className="site-header-nav" aria-label={t('global.siteNavigation')}><HomeLink placement="header" /></nav>
          <h1 className="privacy-header-title">プライバシーポリシー</h1>
        </div>
        <div className="site-header-desc-row"><p className="privacy-header-description">縦綱 / o-sumo のサイトと MCP サーバーにおける情報の取り扱い</p></div>
      </header>
      <main className="privacy-main">
        <SectionList sections={privacySections} />
        <section className="privacy-section" aria-labelledby="privacy-provider-policies-heading">
          <h2 id="privacy-provider-policies-heading" className="privacy-section-heading">提供事業者のポリシー</h2>
          {privacyProviders.map(({ url, labelJa }) => (
            <p className="privacy-text" key={url}><a href={url} target="_blank" rel="noopener noreferrer">{labelJa}</a></p>
          ))}
        </section>
        <div lang="en" role="region" aria-label="English" className="privacy-language-section">
          <h2 className="privacy-language-heading">English</h2>
          <SectionList sections={englishSections} />
          <section className="privacy-section" aria-labelledby="privacy-provider-policies-en-heading">
            <h2 id="privacy-provider-policies-en-heading" className="privacy-section-heading">Provider policies</h2>
            {privacyProviders.map(({ url, labelEn }) => (
              <p className="privacy-text" key={url}><a href={url} target="_blank" rel="noopener noreferrer">{labelEn}</a></p>
            ))}
          </section>
        </div>
      </main>
      <footer className="privacy-footer">
        <nav aria-label={t('a11y.policyLinks')}>
          <HomeLink placement="footer" /><span> | </span>
          <a href="/terms/">利用規約 / Terms of Service</a><span> | </span>
          <a href={contactUrl} target="_blank" rel="noopener noreferrer">運営者への連絡</a>
        </nav>
      </footer>
    </div>
  );
}
