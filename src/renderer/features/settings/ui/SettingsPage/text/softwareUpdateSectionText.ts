// 中文：设置内版本与更新来源选择区域的双语文案。
import { translateI18nText } from 'i18n/proxyText';

export const softwareUpdateSectionText = {
  heading: translateI18nText(
    'settings',
    'page.softwareUpdate.heading',
    '版本与更新'
  ),
  description: translateI18nText(
    'settings',
    'page.softwareUpdate.description',
    '查看当前版本并选择更新来源。'
  ),
  currentVersion: translateI18nText(
    'settings',
    'page.softwareUpdate.currentVersion',
    '当前版本'
  ),
  checkButton: translateI18nText(
    'settings',
    'page.softwareUpdate.checkButton',
    '检查更新'
  ),
  checkingButton: translateI18nText(
    'settings',
    'page.softwareUpdate.checkingButton',
    '正在检查…'
  ),
  retryButton: translateI18nText(
    'settings',
    'page.softwareUpdate.retryButton',
    '重新检查'
  ),
  downloadButton: translateI18nText(
    'settings',
    'page.softwareUpdate.downloadButton',
    '下载更新'
  ),
  downloadingButton: translateI18nText(
    'settings',
    'page.softwareUpdate.downloadingButton',
    '下载中 {{percent}}%'
  ),
  installButton: translateI18nText(
    'settings',
    'page.softwareUpdate.installButton',
    '安装更新'
  ),
  sourceLabel: translateI18nText(
    'settings',
    'page.softwareUpdate.sourceLabel',
    '下载来源'
  ),
  sourceDescription: translateI18nText(
    'settings',
    'page.softwareUpdate.sourceDescription',
    'GitHub 为默认来源，可切换到阿里云 OSS。'
  ),
  githubSource: translateI18nText(
    'settings',
    'page.softwareUpdate.githubSource',
    'GitHub Releases'
  ),
  ossSource: translateI18nText(
    'settings',
    'page.softwareUpdate.ossSource',
    '阿里云 OSS'
  ),
  status: {
    checking: translateI18nText(
      'settings',
      'page.softwareUpdate.status.checking',
      '正在检查更新…'
    ),
    failed: translateI18nText(
      'settings',
      'page.softwareUpdate.status.failed',
      '无法连接更新源。请切换下载来源或稍后重试。'
    ),
    upToDate: translateI18nText(
      'settings',
      'page.softwareUpdate.status.upToDate',
      '当前已是最新版本 v{{version}}。'
    ),
    available: translateI18nText(
      'settings',
      'page.softwareUpdate.status.available',
      '发现新版本 v{{version}}。'
    ),
    downloading: translateI18nText(
      'settings',
      'page.softwareUpdate.status.downloading',
      '正在下载更新 v{{version}}… {{percent}}%'
    ),
    downloaded: translateI18nText(
      'settings',
      'page.softwareUpdate.status.downloaded',
      'v{{version}} 已下载，准备安装。'
    ),
    downloadProgress: translateI18nText(
      'settings',
      'page.softwareUpdate.status.downloadProgress',
      '更新下载进度'
    ),
  },
} as const;
