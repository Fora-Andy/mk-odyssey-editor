import type { Lang } from './i18n';

const RULEBOOK_URL = `${import.meta.env.BASE_URL}docs/odyssey-rulebook-1.1.pdf`;
const REPO_URL = 'https://gitee.com/fora/mk-odyssey-editor';

export default function HomePage({ lang, onStart }: { lang: Lang; onStart: () => void }) {
  const zh = lang === 'zh';
  return (
    <main className="home-page">
      <section className="home-hero">
        <div className="home-kicker">
          {zh ? 'MK · ODYSSEY · FAN TOOLKIT' : 'MK · ODYSSEY · FAN TOOLKIT'}
        </div>
        <h2>{zh ? '自己做《魔法骑士》的敌人与卡牌' : 'Make your own Mage Knight enemies and cards'}</h2>
        <p className="home-lead">
          {zh ? (
            <>
              这是一个基于《魔法骑士》个人DIY扩展“奥德赛”的编辑器，允许你自己制作敌人token与卡牌，同理兼容原版游戏的制作。导出规范基于某宝“正印坊”的模板，你可以自己设计、导出并在该店制作实体版本token。
              <br />
              记得分享你的设计~
            </>
          ) : (
            <>
              An editor for “Odyssey,” a personal DIY expansion for Mage Knight. Create your own enemy tokens and cards — the same workflow also works for the original game. Export specs follow the template from the Taobao print shop “Zhengyinfang,” so you can design, export, and order physical tokens there.
              <br />
              Share your designs!
            </>
          )}
        </p>
        <p className="home-qq">{zh ? 'QQ群：727107682' : 'QQ group: 727107682'}</p>
        <div className="home-actions">
          <button type="button" className="home-primary" onClick={onStart}>
            {zh ? '进入编辑器' : 'Open editor'}
          </button>
          <a className="home-button rulebook" href={RULEBOOK_URL} target="_blank" rel="noreferrer">
            {zh ? '查看奥德赛规则书 1.1' : 'Open Odyssey rulebook 1.1'}
          </a>
          <a className="home-link" href={REPO_URL} target="_blank" rel="noreferrer">
            {zh ? 'Gitee 仓库 / 源码' : 'Gitee repository'}
          </a>
        </div>
        <p className="home-note">
          {zh
            ? '规则书为官方文档，后续如有更新以仓库中的 PDF 为准。'
            : 'The rulebook is an official document; if it is updated, the PDF in this repository is the reference.'}
        </p>
      </section>

      <section className="home-grid" aria-label={zh ? '功能' : 'Features'}>
        <article className="home-card">
          <span className="home-card-index">01</span>
          <h3>{zh ? '敌人 Token' : 'Enemy tokens'}</h3>
          <p>
            {zh
              ? '护甲、攻击、防御、名望、召唤与插画位置统一排版，支持逐卡微调。'
              : 'Armour, attacks, defence, renown, summons and art placement in one layout, with per-card overrides.'}
          </p>
        </article>
        <article className="home-card">
          <span className="home-card-index">02</span>
          <h3>{zh ? '四类卡牌' : 'Four card types'}</h3>
          <p>
            {zh
              ? '行动卡、法术卡、神器卡、部队卡共用一套编辑工作台。'
              : 'Action, spell, artifact and unit cards share one editing workspace.'}
          </p>
        </article>
        <article className="home-card">
          <span className="home-card-index">03</span>
          <h3>{zh ? '旧表与导出' : 'Import & export'}</h3>
          <p>
            {zh
              ? '支持旧版 CSV/XLSX 事实表导入，单张 PNG 与批量 ZIP 导出。'
              : 'Import legacy CSV/XLSX fact tables; export single PNGs or batch ZIPs.'}
          </p>
        </article>
      </section>

      <section className="home-disclaimer">
        <strong>{zh ? '非官方、非商业同人项目' : 'Unofficial, non-commercial fan project'}</strong>
        <span>
          {zh
            ? '代码采用 MIT License；public/assets 中的游戏/作者素材不适用 MIT，仅供个人非商业同人使用。详见仓库 ASSETS.md。'
            : 'Code is MIT-licensed. Game/author assets under public/assets are not MIT-licensed and are for personal, non-commercial fan use only. See ASSETS.md.'}
        </span>
      </section>
    </main>
  );
}
