import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ENEMIES } from './data/enemies';
import { STORAGE_KEY } from './core/app-constants';
import { setFontLang } from './core/fonts';
import HomePage from './ui/HomePage';
import { makeT, type Lang } from './ui/i18n';
import type { EnemyWorkspaceStatus } from './ui/EnemyWorkspace';

// 各工作区按页签按需加载：首屏（主页）不再解析敌人布局数据（约 900KB JSON）与各类卡牌渲染器。
const EnemyWorkspace = lazy(() => import('./ui/EnemyWorkspace'));
const ActionWorkspace = lazy(() => import('./ui/ActionWorkspace'));
const ProliferationWorkspace = lazy(() => import('./ui/ProliferationWorkspace'));
const CardWorkspace = lazy(() => import('./ui/CardWorkspace'));
const SummonWorkspace = lazy(() => import('./ui/SummonWorkspace'));
const SettingsPage = lazy(() => import('./ui/SettingsPage'));

type Tab = 'home' | 'enemy' | 'action' | 'spell' | 'artifact' | 'proliferation' | 'unit' | 'summon' | 'settings';
const TABS: Tab[] = ['home', 'enemy', 'action', 'spell', 'artifact', 'proliferation', 'unit', 'summon', 'settings'];

const LANG_KEY = 'mk-odyssey-card-generator/lang';

/** 敌人页首次打开前，页脚先用本地草稿条数（与 EnemyWorkspace.loadInitialRecords 口径一致）。 */
function initialEnemyCount(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const data = JSON.parse(raw) as { records?: unknown };
      if (Array.isArray(data?.records)) return data.records.length;
    }
  } catch {
    /* 忽略损坏的本地草稿，回退到示例数量 */
  }
  return ENEMIES.length;
}

export default function App() {
  const [lang, setLang] = useState<Lang>(() => {
    const saved = localStorage.getItem(LANG_KEY);
    return saved === 'en' ? 'en' : 'zh';
  });
  const t = useMemo(() => makeT(lang), [lang]);
  const [cardsOpen, setCardsOpen] = useState(false);
  const [cardsPinned, setCardsPinned] = useState(false);
  const cardsMenuRef = useRef<HTMLDivElement | null>(null);
  /** 悬停收起延迟：按钮和下拉之间有 6px 空隙，鼠标穿过去时不要立刻收起 */
  const cardsCloseTimer = useRef<number | null>(null);

  const clearCardsClose = () => {
    if (cardsCloseTimer.current !== null) {
      window.clearTimeout(cardsCloseTimer.current);
      cardsCloseTimer.current = null;
    }
  };

  const scheduleCardsClose = () => {
    clearCardsClose();
    cardsCloseTimer.current = window.setTimeout(() => {
      setCardsOpen(false);
      cardsCloseTimer.current = null;
    }, 180);
  };

  useEffect(
    () => () => {
      if (cardsCloseTimer.current !== null) window.clearTimeout(cardsCloseTimer.current);
    },
    [],
  );

  // 功能牌下拉：点击页面其它位置或按 Esc 收起并取消固定
  useEffect(() => {
    if (!cardsOpen && !cardsPinned) return undefined;
    const onDown = (event: MouseEvent) => {
      if (cardsMenuRef.current?.contains(event.target as Node)) return;
      setCardsOpen(false);
      setCardsPinned(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setCardsOpen(false);
        setCardsPinned(false);
      }
    };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [cardsOpen, cardsPinned]);
  const [tab, setTab] = useState<Tab>(() => {
    if (typeof window !== 'undefined') {
      const fromQuery = new URLSearchParams(window.location.search).get('tab');
      if (fromQuery && (TABS as readonly string[]).includes(fromQuery)) {
        return fromQuery as Tab;
      }
      const fromHash = window.location.hash.replace('#', '');
      if ((TABS as readonly string[]).includes(fromHash)) return fromHash as Tab;
    }
    return 'home';
  });
  // 敌人页首次打开后保持挂载（隐藏）——保持草稿 / 选择 / 搜索不被页签切换清空。
  const [enemyOpened, setEnemyOpened] = useState(tab === 'enemy');
  const [enemyStatus, setEnemyStatus] = useState<EnemyWorkspaceStatus>(() => ({
    ready: true,
    warnings: 0,
    records: initialEnemyCount(),
  }));

  useEffect(() => {
    localStorage.setItem(LANG_KEY, lang);
    // 卡面字体跟着编辑器语言走（中文重宋体 / 英文 Bangle+MoolBoran）
    setFontLang(lang);
  }, [lang]);

  useEffect(() => {
    if (tab === 'enemy') setEnemyOpened(true);
  }, [tab]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <h1>{t('app.title')}</h1>
          <span className="muted">{t('app.subtitle')}</span>
        </div>
        <nav className="tabs">
          <button className={tab === 'home' ? 'on' : ''} onClick={() => setTab('home')}>
            {t('tab.home')}
          </button>
          <button className={tab === 'enemy' ? 'on' : ''} onClick={() => setTab('enemy')}>
            {t('tab.enemy')}
          </button>
                    <div
            className="tab-dropdown"
            ref={cardsMenuRef}
            onMouseEnter={() => {
              clearCardsClose();
              setCardsOpen(true);
            }}
            onMouseLeave={scheduleCardsClose}
          >
            <button
              className={['action', 'proliferation', 'spell', 'artifact'].includes(tab) ? 'on' : ''}
              aria-haspopup="menu"
              aria-expanded={cardsOpen || cardsPinned}
              onClick={() => {
                // 只负责固定 / 取消固定下拉，不切页签
                clearCardsClose();
                if (cardsPinned) {
                  setCardsPinned(false);
                  setCardsOpen(false);
                } else {
                  setCardsPinned(true);
                  setCardsOpen(true);
                }
              }}
            >
              {t('tab.cards')}
            </button>
            {(cardsOpen || cardsPinned) && (
              <div className="tab-menu" role="menu">
                <div className="tab-menu-hint">{t('tab.cardsHint')}</div>
                {([
                  ['action', 'tab.action'],
                  ['spell', 'tab.spell'],
                  ['artifact', 'tab.artifact'],
                  ['proliferation', 'tab.proliferation'],
                ] as [Tab, string][]).map(([id, label]) => (
                  <button
                    key={id}
                    role="menuitem"
                    className={tab === id ? 'on' : ''}
                    onClick={() => {
                      clearCardsClose();
                      setTab(id);
                      setCardsOpen(false);
                      setCardsPinned(false);
                    }}
                  >
                    {t(label)}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button className={tab === 'unit' ? 'on' : ''} onClick={() => setTab('unit')}>
            {t('tab.unit')}
          </button>
          <button className={tab === 'summon' ? 'on' : ''} onClick={() => setTab('summon')}>
            {t('tab.summon')}
          </button>
          <button className={tab === 'settings' ? 'on' : ''} onClick={() => setTab('settings')}>
            {t('tab.settings')}
          </button>
        </nav>
        <div className="lang">
          <span className="muted">{t('lang.label')}</span>
          <button className={lang === 'zh' ? 'on' : ''} onClick={() => setLang('zh')}>
            {lang === 'en' ? 'Chinese' : '中文'}
          </button>
          <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>
            EN
          </button>
        </div>
      </header>

      <Suspense fallback={<div className="placeholder">{lang === 'en' ? 'Loading…' : '载入中…'}</div>}>
        {tab === 'home' && <HomePage lang={lang} onStart={() => setTab('enemy')} />}

        {tab === 'action' && <ActionWorkspace lang={lang} t={t} />}
        {tab === 'proliferation' && <ProliferationWorkspace lang={lang} t={t} />}
        {tab === 'spell' && <CardWorkspace kind="spell" lang={lang} t={t} />}
        {tab === 'artifact' && <CardWorkspace kind="artifact" lang={lang} t={t} />}
        {tab === 'unit' && <CardWorkspace kind="unit" lang={lang} t={t} />}

        {tab === 'summon' && <SummonWorkspace lang={lang} t={t} />}

        {tab === 'settings' && <SettingsPage lang={lang} t={t} setLang={setLang} />}

        {/* 放在最后：敌人页切走后保持挂载但隐藏；DOM 顺序让当前页签的控件排在隐藏敌人页之前，
            浏览器验收脚本的 querySelector / 按文字找按钮仍会命中当前页签。 */}
        {(enemyOpened || tab === 'enemy') && (
          <EnemyWorkspace lang={lang} t={t} active={tab === 'enemy'} onStatus={setEnemyStatus} />
        )}
      </Suspense>

      <footer className="statusbar">
        <span>{enemyStatus.ready ? t('status.ready') : t('status.loading')}</span>
        <span className="spacer" />
        {enemyStatus.warnings > 0 && <span className="warn">{enemyStatus.warnings} {t('status.warnings')}</span>}
        <span className="muted">{enemyStatus.records} {t('status.records')}</span>
      </footer>
    </div>
  );
}
