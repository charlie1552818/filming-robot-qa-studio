import { AlertTriangle, Download, X } from 'lucide-react';

export function WeChatNoticeBanner({
  visible,
  onDismiss,
  onExportBackup,
}: {
  visible: boolean;
  onDismiss: () => void;
  onExportBackup: () => void;
}) {
  if (!visible) return null;
  return (
    <div className="wechat-banner" role="region" aria-label="微信内置浏览器提示">
      <div className="wechat-banner__inner">
        <AlertTriangle size={15} className="wechat-banner__icon" aria-hidden="true" />
        <span className="wechat-banner__text">
          当前为微信内置浏览器：原件下载可能受限，且学习进度仅存在本缓存中。请点右上角 <strong>···</strong> 选择「在浏览器打开」，或随时导出进度备份。
        </span>
        <div className="btn-group">
          <button type="button" className="btn btn--secondary btn--xs" onClick={onExportBackup}>
            <Download size={12} aria-hidden="true" />
            <span>导出进度</span>
          </button>
          <button type="button" className="icon-btn icon-btn--xs" aria-label="关闭微信提示" onClick={onDismiss}>
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
