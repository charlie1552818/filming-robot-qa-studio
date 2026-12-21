import { useState, type FormEvent } from 'react';
import { CloudMoon, Eye, EyeOff, KeyRound, Lock, Moon, ShieldCheck, Sun, Waves } from 'lucide-react';
import {
  unlockVaultWithPassphrase,
  type VaultHeader,
} from '../utils/vaultCrypto';
import { THEME_META, type ThemeMode } from '../utils/themeSchedule';

interface VaultLockScreenProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onUnlocked: (header: VaultHeader) => void;
}

export function VaultLockScreen({ theme, onToggleTheme, onUnlocked }: VaultLockScreenProps) {
  const [passphrase, setPassphrase] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [remember, setRemember] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!passphrase.trim()) {
      setErrorMsg('请输入你的个人访问口令');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const header = await unlockVaultWithPassphrase(passphrase, remember);
      onUnlocked(header);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '口令校验失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="vault-gate">
      <div className="vault-gate__topbar">
        <div className="brand">
          <span className="brand__mark" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 64 64" fill="none">
              <rect x="11" y="42" width="16" height="11" fill="currentColor" />
              <path d="M19 42V27M23 23H33" stroke="currentColor" strokeWidth="4.5" />
              <rect x="15" y="19" width="8" height="8" stroke="currentColor" strokeWidth="4.5" />
              <rect x="33" y="13" width="20" height="20" stroke="currentColor" strokeWidth="4.5" />
              <rect x="40" y="20" width="6" height="6" fill="currentColor" />
              <path d="M33 43H53M33 50H46" stroke="currentColor" strokeWidth="4.5" />
            </svg>
          </span>
          <span className="brand__name">飞触学习</span>
        </div>

        <button
          type="button"
          className="theme-cycle-btn"
          onClick={onToggleTheme}
          title={`当前主题：${THEME_META[theme].label}`}
        >
          {theme === 'suncoast' ? (
            <Waves size={16} aria-hidden="true" />
          ) : theme === 'suncoast-dark' ? (
            <CloudMoon size={16} aria-hidden="true" />
          ) : theme === 'light' ? (
            <Sun size={16} aria-hidden="true" />
          ) : (
            <Moon size={16} aria-hidden="true" />
          )}
          <span className="theme-cycle-btn__label">{THEME_META[theme].short}</span>
        </button>
      </div>

      <main className="vault-gate__main">
        <section className="vault-card" aria-label="飞触学习私人登录">
          <div className="vault-card__badge">
            <Lock size={14} aria-hidden="true" />
            <span>AES-256-GCM 端到端私人加密学习库</span>
          </div>

          <h1 className="vault-card__title">飞触学习 · 个人总括工作台</h1>
          <p className="vault-card__desc">
            包含你的全部课程学习计划、本地聊天记录、四周任务书、学长 35 页评审与 2026 顶会论文索引、刷题巩固库以及实战评测工具。全部数据在构建时已加密，仅在当前浏览器内存中解密，未经口令授权无法读取任何明文。
          </p>

          <form className="vault-form" onSubmit={(e) => void handleSubmit(e)}>
            <label className="vault-form__label" htmlFor="vault-pass-input">
              <KeyRound size={15} aria-hidden="true" />
              <span>个人访问口令</span>
            </label>
            <div className="vault-input-wrap">
              <input
                id="vault-pass-input"
                type={showPass ? 'text' : 'password'}
                className="vault-input"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="输入个人口令以解密全部工作台数据…"
                autoComplete="current-password"
                autoFocus
                disabled={submitting}
              />
              <button
                type="button"
                className="vault-eye-btn"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? '隐藏口令' : '显示口令'}
              >
                {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            <label className="vault-check">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              <span>在当前个人设备记住登录状态，公共电脑请取消勾选</span>
            </label>

            {errorMsg && (
              <div className="vault-error" role="alert">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              className="btn btn--primary vault-submit"
              disabled={submitting}
            >
              <ShieldCheck size={16} aria-hidden="true" />
              <span>{submitting ? '正在本地 PBKDF2 派生密钥并解密…' : '解密进入飞触学习'}</span>
            </button>
          </form>

          <div className="vault-card__foot">
            <span>复用 ds 完整 4 主题引擎与 7 大核心模块 · 顶栏可随时一键锁定退出</span>
          </div>
        </section>
      </main>
    </div>
  );
}
