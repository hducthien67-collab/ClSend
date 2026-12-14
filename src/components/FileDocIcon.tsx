import React from 'react';
import { LanguageCode, useLanguage, pickLang } from '../context/LanguageContext';

export type DocumentTypeInfo = {
  label: string;
  badge: string;
  color: string;
  bgLight: string;
  borderLight: string;
  gradient: string;
  ext: string;
};

/**
 * Returns precise metadata, labels, and color theme based on file extension and MIME type.
 */
export function getDocumentTypeInfo(fileName?: string, mimeType?: string, lang: LanguageCode = 'en'): DocumentTypeInfo {
  const pick = (vi: string, en: string, zh?: string) => pickLang(lang, vi, en, zh);
  const name = fileName || '';
  const cleanName = name.split('?')[0].split('#')[0];
  const ext = (cleanName.includes('.') ? cleanName.split('.').pop() || '' : '').toLowerCase();
  const mime = (mimeType || '').toLowerCase();

  // PDF Document
  if (ext === 'pdf' || mime.includes('pdf')) {
    return {
      label: pick('Tài liệu PDF', 'PDF Document', 'PDF 文档'),
      badge: 'PDF',
      color: 'text-red-400',
      bgLight: 'bg-red-500/10',
      borderLight: 'border-red-500/30',
      gradient: 'from-red-500/20 to-rose-600/30',
      ext: 'pdf'
    };
  }

  // .rtf Rich Text Format
  if (ext === 'rtf' || mime.includes('rtf')) {
    return {
      label: pick('Tài liệu Rich Text (.rtf)', 'Rich Text (.rtf)', '富文本文档 (.rtf)'),
      badge: 'RTF',
      color: 'text-purple-400',
      bgLight: 'bg-purple-500/10',
      borderLight: 'border-purple-500/30',
      gradient: 'from-purple-500/20 to-fuchsia-600/30',
      ext: 'rtf'
    };
  }

  // .odt OpenDocument Text
  if (ext === 'odt' || mime.includes('opendocument.text')) {
    return {
      label: pick('Tài liệu OpenDocument (.odt)', 'OpenDocument (.odt)', '开放文档 (.odt)'),
      badge: 'ODT',
      color: 'text-emerald-400',
      bgLight: 'bg-emerald-500/10',
      borderLight: 'border-emerald-500/30',
      gradient: 'from-emerald-500/20 to-teal-600/30',
      ext: 'odt'
    };
  }

  // .pages Apple Pages Document
  if (ext === 'pages' || mime.includes('iwork.pages')) {
    return {
      label: pick('Tài liệu Pages (.pages)', 'Pages Document (.pages)', 'Pages 文稿 (.pages)'),
      badge: 'PAGES',
      color: 'text-amber-400',
      bgLight: 'bg-amber-500/10',
      borderLight: 'border-amber-500/30',
      gradient: 'from-amber-500/20 to-orange-600/30',
      ext: 'pages'
    };
  }

  // Word Document (.doc / .docx / .docm / .dot / .dotx / .dotm / .docc)
  if (['docx', 'doc', 'docm', 'dot', 'dotx', 'dotm', 'docc'].includes(ext) || mime.includes('word') || mime.includes('officedocument.wordprocessingml')) {
    const isDoc = ext === 'doc' || ext === 'dot';
    return {
      label: pick('Tài liệu Word', 'Word Document', 'Word 文档'),
      badge: ext ? ext.toUpperCase() : 'DOCX',
      color: isDoc ? 'text-sky-400' : 'text-blue-400',
      bgLight: isDoc ? 'bg-sky-500/10' : 'bg-blue-500/10',
      borderLight: isDoc ? 'border-sky-500/30' : 'border-blue-500/30',
      gradient: isDoc ? 'from-sky-500/20 to-blue-600/30' : 'from-blue-500/20 to-indigo-600/30',
      ext: ext || 'docx'
    };
  }

  // Spreadsheets & Tabular Data (.xls / .xlsx / .xlsm / .xltx / .xltm / .csv / .ods / .tsv)
  if (['xlsx', 'xls', 'xlsm', 'xltx', 'xltm', 'csv', 'ods', 'tsv'].includes(ext) || mime.includes('excel') || mime.includes('spreadsheetml') || mime.includes('opendocument.spreadsheet') || mime.includes('csv') || mime.includes('tab-separated-values')) {
    const badge = ext ? ext.toUpperCase() : 'XLSX';
    const label =
      ext === 'csv'
        ? pick('Dữ liệu bảng CSV', 'CSV Data Sheet', 'CSV 数据表')
        : ext === 'tsv'
        ? pick('Dữ liệu TSV', 'TSV Data Sheet', 'TSV 数据表')
        : ext === 'ods'
        ? pick('Bảng tính OpenDocument (.ods)', 'OpenDocument Sheet (.ods)', '开放电子表格 (.ods)')
        : pick('Bảng tính Excel', 'Excel Spreadsheet', 'Excel 电子表格');
    return {
      label,
      badge,
      color: ext === 'tsv' ? 'text-sky-400' : ext === 'csv' ? 'text-teal-400' : 'text-emerald-400',
      bgLight: ext === 'tsv' ? 'bg-sky-500/10' : ext === 'csv' ? 'bg-teal-500/10' : 'bg-emerald-500/10',
      borderLight: ext === 'tsv' ? 'border-sky-500/30' : ext === 'csv' ? 'border-teal-500/30' : 'border-emerald-500/30',
      gradient: 'from-emerald-500/20 to-teal-600/30',
      ext: ext || 'xlsx'
    };
  }

  // Presentations (.ppt / .pptx / .pptm / .pps / .ppsx / .ppsm / .potx / .potm / .odp / .key)
  if (['pptx', 'ppt', 'pptm', 'pps', 'ppsx', 'ppsm', 'potx', 'potm', 'odp', 'key'].includes(ext) || mime.includes('presentation') || mime.includes('powerpoint') || mime.includes('opendocument.presentation') || mime.includes('iwork.keynote')) {
    const label =
      ext === 'key'
        ? pick('Bản trình chiếu Keynote', 'Keynote Presentation', 'Keynote 演示文稿')
        : ext === 'odp'
        ? pick('Bản trình chiếu ODP', 'OpenDocument Slides (.odp)', '开放演示文稿 (.odp)')
        : pick('Bản trình chiếu PowerPoint', 'PowerPoint Presentation', 'PowerPoint 演示文稿');
    return {
      label,
      badge: ext ? ext.toUpperCase() : 'PPTX',
      color: ext === 'key' ? 'text-sky-400' : ext === 'odp' ? 'text-amber-400' : 'text-orange-400',
      bgLight: ext === 'key' ? 'bg-sky-500/10' : ext === 'odp' ? 'bg-amber-500/10' : 'bg-orange-500/10',
      borderLight: ext === 'key' ? 'border-sky-500/30' : ext === 'odp' ? 'border-amber-500/30' : 'border-orange-500/30',
      gradient: 'from-orange-500/20 to-red-600/30',
      ext: ext || 'pptx'
    };
  }

  // Design, 3D & CAD
  if (['psd', 'ai', 'sketch', 'fig', 'blend', 'obj', 'fbx', 'stl', 'step', 'stp', 'dwg', 'dxf'].includes(ext)) {
    const is3dOrCad = ['blend', 'obj', 'fbx', 'stl', 'step', 'stp', 'dwg', 'dxf'].includes(ext);
    return {
      label: is3dOrCad
        ? pick('Mô hình 3D / Bản vẽ CAD ({ext})', '3D / CAD File ({ext})', '3D / CAD 文件 ({ext})').replace('{ext}', ext.toUpperCase())
        : pick('Tệp thiết kế ({ext})', 'Design File ({ext})', '设计文件 ({ext})').replace('{ext}', ext.toUpperCase()),
      badge: ext.toUpperCase(),
      color: ['psd', 'fbx', 'step', 'stp'].includes(ext) ? 'text-sky-400' : ['ai', 'blend', 'sketch'].includes(ext) ? 'text-amber-400' : 'text-purple-400',
      bgLight: 'bg-indigo-500/10',
      borderLight: 'border-indigo-500/30',
      gradient: 'from-indigo-500/20 to-sky-600/30',
      ext
    };
  }

  // Fonts
  if (['ttf', 'otf', 'woff', 'woff2', 'eot'].includes(ext) || mime.includes('font')) {
    return {
      label: pick('Phông chữ ({ext})', 'Font File ({ext})', '字体文件 ({ext})').replace('{ext}', ext.toUpperCase()),
      badge: ext.toUpperCase(),
      color: 'text-fuchsia-400',
      bgLight: 'bg-fuchsia-500/10',
      borderLight: 'border-fuchsia-500/30',
      gradient: 'from-purple-500/20 to-pink-600/30',
      ext: ext || 'ttf'
    };
  }

  // Disk & VM Images
  if (['iso', 'img', 'dmg', 'vhd', 'vhdx', 'vmdk'].includes(ext) || mime.includes('iso9660') || mime.includes('apple-diskimage')) {
    return {
      label: pick('Ảnh đĩa / Máy ảo ({ext})', 'Disk / VM Image ({ext})', '磁盘镜像 ({ext})').replace('{ext}', ext.toUpperCase()),
      badge: ext.toUpperCase(),
      color: 'text-sky-400',
      bgLight: 'bg-sky-500/10',
      borderLight: 'border-sky-500/30',
      gradient: 'from-sky-500/20 to-slate-600/30',
      ext
    };
  }

  // Databases & Backups
  if (['sql', 'db', 'sqlite', 'sqlite3', 'mdb', 'accdb', 'dbf', 'bak'].includes(ext) || mime.includes('sqlite') || mime.includes('sql')) {
    return {
      label: ext === 'bak'
        ? pick('Tệp sao lưu (.bak)', 'Backup File (.bak)', '备份文件 (.bak)')
        : pick('Cơ sở dữ liệu ({ext})', 'Database ({ext})', '数据库 ({ext})').replace('{ext}', ext.toUpperCase()),
      badge: ext.toUpperCase(),
      color: ext === 'bak' ? 'text-emerald-400' : 'text-cyan-400',
      bgLight: ext === 'bak' ? 'bg-emerald-500/10' : 'bg-cyan-500/10',
      borderLight: ext === 'bak' ? 'border-emerald-500/30' : 'border-cyan-500/30',
      gradient: 'from-cyan-500/20 to-blue-600/30',
      ext
    };
  }

  // Certificates & Keys
  if (['pem', 'crt', 'cer'].includes(ext) || mime.includes('x509') || mime.includes('pkix')) {
    return {
      label: pick('Chứng chỉ / Khóa bảo mật ({ext})', 'Security Certificate / Key ({ext})', '安全证书 / 密钥 ({ext})').replace('{ext}', ext.toUpperCase()),
      badge: ext.toUpperCase(),
      color: 'text-amber-400',
      bgLight: 'bg-amber-500/10',
      borderLight: 'border-amber-500/30',
      gradient: 'from-amber-500/20 to-yellow-600/30',
      ext
    };
  }

  // Torrent
  if (ext === 'torrent' || mime.includes('bittorrent')) {
    return {
      label: pick('Tệp BitTorrent (.torrent)', 'Torrent File (.torrent)', '种子文件 (.torrent)'),
      badge: 'TORRENT',
      color: 'text-emerald-400',
      bgLight: 'bg-emerald-500/10',
      borderLight: 'border-emerald-500/30',
      gradient: 'from-emerald-500/20 to-green-600/30',
      ext: 'torrent'
    };
  }

  // Plain Text / Markdown / Log / Config
  if (['txt', 'md', 'markdown', 'log', 'nfo', 'ini', 'cfg', 'conf', 'env'].includes(ext) || mime.startsWith('text/plain')) {
    const label =
      ext === 'md'
        ? 'Markdown'
        : ext === 'log'
        ? pick('Nhật ký hệ thống (.log)', 'System Log (.log)', '系统日志 (.log)')
        : ['ini', 'cfg', 'conf', 'env'].includes(ext)
        ? pick('Tệp cấu hình ({ext})', 'Config File ({ext})', '配置文件 ({ext})').replace('{ext}', ext.toUpperCase())
        : pick('Tập tin văn bản', 'Text File', '文本文件');
    return {
      label,
      badge: ext ? ext.toUpperCase() : 'TXT',
      color: ext === 'env' ? 'text-emerald-400' : 'text-slate-300',
      bgLight: ext === 'env' ? 'bg-emerald-500/10' : 'bg-slate-700/30',
      borderLight: ext === 'env' ? 'border-emerald-500/30' : 'border-slate-600/40',
      gradient: 'from-slate-700/30 to-slate-800/40',
      ext: ext || 'txt'
    };
  }

  // E-book formats
  if (['epub', 'mobi', 'azw', 'azw3', 'fb2', 'djvu'].includes(ext)) {
    return {
      label: pick('Sách điện tử ({ext})', 'E-Book ({ext})', '电子书 ({ext})').replace('{ext}', ext.toUpperCase()),
      badge: ext.toUpperCase(),
      color: ['azw', 'azw3'].includes(ext) ? 'text-amber-400' : 'text-emerald-400',
      bgLight: 'bg-emerald-500/10',
      borderLight: 'border-emerald-500/30',
      gradient: 'from-emerald-500/20 to-teal-600/30',
      ext: ext || 'epub'
    };
  }

  // Code / Source files
  if (['ts', 'tsx', 'js', 'jsx', 'json', 'html', 'css', 'py', 'java', 'c', 'cpp', 'cs', 'go', 'rs', 'php', 'sh', 'yaml', 'yml', 'toml', 'xml'].includes(ext)) {
    return {
      label: pick('Mã nguồn / Cấu hình ({ext})', 'Source / Data ({ext})', '源代码 / 配置 ({ext})').replace('{ext}', ext.toUpperCase()),
      badge: ext.toUpperCase(),
      color: ['js', 'jsx'].includes(ext) ? 'text-yellow-400' : ['html', 'rs', 'yml'].includes(ext) ? 'text-orange-400' : 'text-cyan-400',
      bgLight: 'bg-cyan-500/10',
      borderLight: 'border-cyan-500/30',
      gradient: 'from-cyan-500/20 to-blue-600/30',
      ext: ext || 'code'
    };
  }

  // Compressed / Archive
  if (['zip', 'rar', '7z', '7zip', 'tar', 'gz', 'gzip', 'bz2', 'bzip2', 'xz', 'zst', 'zstd', 'zstandard'].includes(ext) || mime.includes('zip') || mime.includes('compressed') || mime.includes('x-rar') || mime.includes('x-7z')) {
    return {
      label: pick('Tệp nén lưu trữ', 'Compressed Archive', '压缩存档'),
      badge: ext ? ext.toUpperCase() : 'ZIP',
      color: 'text-rose-400',
      bgLight: 'bg-rose-500/10',
      borderLight: 'border-rose-500/30',
      gradient: 'from-rose-500/20 to-amber-600/30',
      ext: ext || 'zip'
    };
  }

  // Audio
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'wma', 'opus'].includes(ext)) {
    return {
      label: pick('Tập tin âm thanh', 'Audio File', '音频文件'),
      badge: ext ? ext.toUpperCase() : 'MP3',
      color: 'text-violet-400',
      bgLight: 'bg-violet-500/10',
      borderLight: 'border-violet-500/30',
      gradient: 'from-violet-500/20 to-blue-600/30',
      ext: ext || 'mp3'
    };
  }

  // Video
  if (mime.startsWith('video/') || ['mp4', 'mkv', 'mov', 'avi', 'wmv', 'webm', 'flv', '3gp', 'm4v', 'ogv', 'mpeg', 'mpg', 'm2ts', 'mts'].includes(ext)) {
    return {
      label: pick('Tập tin Video', 'Video File', '视频文件'),
      badge: ext ? ext.toUpperCase() : 'MP4',
      color: 'text-blue-400',
      bgLight: 'bg-blue-500/10',
      borderLight: 'border-blue-500/30',
      gradient: 'from-blue-500/20 to-rose-600/30',
      ext: ext || 'mp4'
    };
  }

  // Images & RAW Photography
  if (mime.startsWith('image/') || ['jpg', 'jpeg', 'jfif', 'png', 'apng', 'gif', 'webp', 'svg', 'bmp', 'dib', 'tiff', 'tif', 'heic', 'heif', 'ico', 'raw', 'cr2', 'nef', 'dng', 'avif'].includes(ext)) {
    return {
      label: ['raw', 'cr2', 'nef', 'dng'].includes(ext)
        ? pick('Ảnh RAW máy ảnh', 'RAW Camera Image', 'RAW 相机原图')
        : ext === 'svg'
        ? pick('Đồ họa Vector SVG', 'SVG Vector Graphic', 'SVG 矢量图')
        : pick('Hình ảnh', 'Image File', '图片文件'),
      badge: ext ? ext.toUpperCase() : 'IMG',
      color: 'text-teal-400',
      bgLight: 'bg-teal-500/10',
      borderLight: 'border-teal-500/30',
      gradient: 'from-teal-500/20 to-emerald-600/30',
      ext: ext || 'jpg'
    };
  }

  // Executable / Package
  if (['apk', 'aab', 'ipa', 'app', 'deb', 'rpm', 'exe', 'msi'].includes(ext)) {
    return {
      label: pick('Gói cài đặt / Ứng dụng ({ext})', 'Installer / App ({ext})', '安装包 ({ext})').replace('{ext}', ext.toUpperCase()),
      badge: ext.toUpperCase(),
      color: ['apk', 'aab'].includes(ext) ? 'text-lime-400' : ['deb', 'rpm'].includes(ext) ? 'text-rose-400' : 'text-sky-400',
      bgLight: 'bg-sky-500/10',
      borderLight: 'border-sky-500/30',
      gradient: 'from-sky-500/20 to-slate-700/40',
      ext
    };
  }

  // Default fallback
  return {
    label: ext ? pick('Tệp {ext}', '{ext} File', '{ext} 文件').replace('{ext}', ext.toUpperCase()) : pick('Tập tin', 'File', '文件'),
    badge: ext ? ext.slice(0, 7).toUpperCase() : 'FILE',
    color: 'text-slate-400',
    bgLight: 'bg-slate-800/40',
    borderLight: 'border-slate-700/50',
    gradient: 'from-slate-800/40 to-slate-900/50',
    ext: ext || 'file'
  };
}

interface FileDocIconProps {
  fileName?: string;
  mimeType?: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'hero';
}

type FormatKind =
  | 'pdf' | 'doc' | 'docx' | 'txt' | 'rtf' | 'odt' | 'pages'
  | 'xls' | 'xlsx' | 'csv' | 'ods' | 'tsv'
  | 'ppt' | 'pptx' | 'odp' | 'key'
  | 'img_photo' | 'png' | 'gif' | 'webp' | 'svg' | 'bmp' | 'tiff' | 'heic' | 'heif' | 'ico' | 'raw' | 'camera_raw'
  | 'mp4' | 'mkv' | 'avi' | 'mov' | 'wmv' | 'webm' | 'flv' | '3gp'
  | 'mp3' | 'wav' | 'flac' | 'aac' | 'ogg' | 'm4a' | 'wma' | 'opus'
  | 'zip' | 'rar' | '7z' | 'tar' | 'gzip' | 'bzip2' | 'xz' | 'zstd'
  | 'html' | 'css' | 'js' | 'ts' | 'py' | 'java' | 'cpp' | 'c' | 'php' | 'go' | 'rs' | 'json' | 'xml'
  | 'exe' | 'msi' | 'apk' | 'aab' | 'ipa' | 'app' | 'deb' | 'rpm'
  | 'sql' | 'sqlite' | 'sqlite3' | 'mdb' | 'table_db' | 'bak'
  | 'psd' | 'ai' | 'sketch' | 'fig' | 'blend' | 'obj' | 'fbx' | 'stl' | 'step' | 'stp' | 'dwg' | 'dxf'
  | 'epub' | 'mobi' | 'azw' | 'azw3' | 'fb2' | 'djvu'
  | 'ttf' | 'otf' | 'woff' | 'woff2' | 'eot'
  | 'iso' | 'img_disk' | 'dmg' | 'vhd' | 'vhdx' | 'vmdk'
  | 'log' | 'ini' | 'cfg' | 'conf' | 'yaml' | 'yml' | 'toml' | 'env' | 'pem' | 'crt' | 'cer' | 'torrent'
  | 'code' | 'generic';

type FormatVisualStyle = {
  bannerColor: string;
  accentColor: string;
  bannerLabel: string;
  borderColor: string;
  sheetFill?: string;
  bannerTextColor?: string;
  variant: 'doc' | 'coloredFold' | 'ribbon';
  kind: FormatKind;
};

function getFormatVisualStyle(ext: string, mimeType?: string): FormatVisualStyle {
  const mime = (mimeType || '').toLowerCase();
  const upperExt = (ext && ext !== 'file' ? ext : 'FILE').slice(0, 7).toUpperCase();

  // 1. Documents
  if (ext === 'pdf' || mime.includes('pdf')) {
    return { bannerColor: '#dc2626', accentColor: '#dc2626', bannerLabel: 'PDF', borderColor: '#737373', variant: 'doc', kind: 'pdf' };
  }
  if (ext === 'doc' || ext === 'dot') {
    return { bannerColor: '#6bb5ef', accentColor: '#569cd6', bannerLabel: upperExt, borderColor: '#737373', variant: 'doc', kind: 'doc' };
  }
  if (['docx', 'docm', 'dotx', 'dotm', 'docc'].includes(ext) || mime.includes('word') || mime.includes('officedocument.wordprocessingml')) {
    return { bannerColor: '#1546a8', accentColor: '#1546a8', bannerLabel: upperExt || 'DOCX', borderColor: '#737373', variant: 'doc', kind: 'docx' };
  }
  if (['txt', 'md', 'markdown', 'nfo'].includes(ext) || mime.startsWith('text/plain')) {
    return { bannerColor: '#697a8e', accentColor: '#7b8085', bannerLabel: upperExt || 'TXT', borderColor: '#737373', variant: 'doc', kind: 'txt' };
  }
  if (ext === 'rtf' || mime.includes('rtf')) {
    return { bannerColor: '#9333ea', accentColor: '#9333ea', bannerLabel: 'RTF', borderColor: '#737373', variant: 'doc', kind: 'rtf' };
  }
  if (ext === 'odt' || mime.includes('opendocument.text')) {
    return { bannerColor: '#009c72', accentColor: '#009c72', bannerLabel: 'ODT', borderColor: '#737373', variant: 'doc', kind: 'odt' };
  }
  if (ext === 'pages' || mime.includes('iwork.pages')) {
    return { bannerColor: '#f59e0b', accentColor: '#f59e0b', bannerLabel: 'PAGES', borderColor: '#737373', variant: 'doc', kind: 'pages' };
  }

  // 2. Spreadsheets & Data
  if (ext === 'xls') {
    return { bannerColor: '#8dc649', accentColor: '#8dc649', bannerLabel: 'XLS', borderColor: '#737373', variant: 'doc', kind: 'xls' };
  }
  if (['xlsx', 'xlsm', 'xltx', 'xltm'].includes(ext) || mime.includes('excel') || mime.includes('spreadsheetml')) {
    return { bannerColor: '#145a32', accentColor: '#145a32', bannerLabel: upperExt || 'XLSX', borderColor: '#737373', variant: 'doc', kind: 'xlsx' };
  }
  if (ext === 'csv' || mime.includes('csv')) {
    return { bannerColor: '#1e787b', accentColor: '#1e787b', bannerLabel: 'CSV', borderColor: '#737373', variant: 'doc', kind: 'csv' };
  }
  if (ext === 'ods' || mime.includes('opendocument.spreadsheet')) {
    return { bannerColor: '#00a36c', accentColor: '#00a36c', bannerLabel: 'ODS', borderColor: '#737373', variant: 'doc', kind: 'ods' };
  }
  if (ext === 'tsv' || mime.includes('tab-separated-values')) {
    return { bannerColor: '#2473b8', accentColor: '#2473b8', bannerLabel: 'TSV', borderColor: '#737373', variant: 'doc', kind: 'tsv' };
  }

  // 3. Presentations
  if (ext === 'ppt' || ext === 'pps') {
    return { bannerColor: '#f37052', accentColor: '#f37052', bannerLabel: upperExt || 'PPT', borderColor: '#737373', variant: 'doc', kind: 'ppt' };
  }
  if (['pptx', 'pptm', 'ppsx', 'ppsm', 'potx', 'potm'].includes(ext) || mime.includes('presentation') || mime.includes('powerpoint')) {
    return { bannerColor: '#c0391b', accentColor: '#c0391b', bannerLabel: upperExt || 'PPTX', borderColor: '#737373', variant: 'doc', kind: 'pptx' };
  }
  if (ext === 'odp' || mime.includes('opendocument.presentation')) {
    return { bannerColor: '#e59417', accentColor: '#e59417', bannerLabel: 'ODP', borderColor: '#737373', variant: 'doc', kind: 'odp' };
  }
  if (ext === 'key' || mime.includes('iwork.keynote')) {
    return { bannerColor: '#178ad6', accentColor: '#178ad6', bannerLabel: 'KEY', borderColor: '#737373', variant: 'doc', kind: 'key' };
  }

  // 4. Images
  if (ext === 'jpg') {
    return { bannerColor: '#4aa8eb', accentColor: '#4aa8eb', bannerLabel: 'JPG', borderColor: '#374151', variant: 'coloredFold', kind: 'img_photo' };
  }
  if (ext === 'jpeg' || ext === 'jfif') {
    return { bannerColor: '#2f65d0', accentColor: '#2f65d0', bannerLabel: upperExt || 'JPEG', borderColor: '#374151', variant: 'coloredFold', kind: 'img_photo' };
  }
  if (ext === 'png' || ext === 'apng') {
    return { bannerColor: '#14968c', accentColor: '#14968c', bannerLabel: upperExt || 'PNG', borderColor: '#374151', variant: 'coloredFold', kind: 'png' };
  }
  if (ext === 'gif') {
    return { bannerColor: '#8b409c', accentColor: '#8b409c', bannerLabel: 'GIF', borderColor: '#374151', variant: 'coloredFold', kind: 'gif' };
  }
  if (ext === 'webp') {
    return { bannerColor: '#3c4b96', accentColor: '#3c4b96', bannerLabel: 'WEBP', borderColor: '#374151', variant: 'coloredFold', kind: 'webp' };
  }
  if (ext === 'svg') {
    return { bannerColor: '#f5841f', accentColor: '#f5841f', bannerLabel: 'SVG', borderColor: '#374151', variant: 'coloredFold', kind: 'svg' };
  }
  if (ext === 'bmp' || ext === 'dib') {
    return { bannerColor: '#5c6e82', accentColor: '#5c6e82', bannerLabel: upperExt || 'BMP', borderColor: '#374151', variant: 'coloredFold', kind: 'bmp' };
  }
  if (ext === 'tiff') {
    return { bannerColor: '#008c62', accentColor: '#008c62', bannerLabel: 'TIFF', borderColor: '#374151', variant: 'coloredFold', kind: 'tiff' };
  }
  if (ext === 'tif') {
    return { bannerColor: '#2ea085', accentColor: '#2ea085', bannerLabel: 'TIF', borderColor: '#374151', variant: 'coloredFold', kind: 'tiff' };
  }
  if (ext === 'heic') {
    return { bannerColor: '#9c216e', accentColor: '#9c216e', bannerLabel: 'HEIC', borderColor: '#374151', variant: 'coloredFold', kind: 'heic' };
  }
  if (ext === 'heif') {
    return { bannerColor: '#e8548d', accentColor: '#e8548d', bannerLabel: 'HEIF', borderColor: '#374151', variant: 'coloredFold', kind: 'heif' };
  }
  if (ext === 'ico') {
    return { bannerColor: '#c9981c', accentColor: '#c9981c', bannerLabel: 'ICO', borderColor: '#374151', variant: 'coloredFold', kind: 'ico' };
  }
  if (ext === 'raw' || ext === 'dng') {
    return { bannerColor: '#c81e45', accentColor: '#c81e45', bannerLabel: upperExt || 'RAW', borderColor: '#374151', variant: 'coloredFold', kind: 'raw' };
  }
  if (ext === 'cr2') {
    return { bannerColor: '#a31b1b', accentColor: '#a31b1b', bannerLabel: 'CR2', borderColor: '#374151', variant: 'coloredFold', kind: 'camera_raw' };
  }
  if (ext === 'nef') {
    return { bannerColor: '#7d162e', accentColor: '#7d162e', bannerLabel: 'NEF', borderColor: '#374151', variant: 'coloredFold', kind: 'camera_raw' };
  }
  if (mime.startsWith('image/') || ext === 'avif') {
    return { bannerColor: '#14968c', accentColor: '#14968c', bannerLabel: upperExt || 'IMG', borderColor: '#374151', variant: 'coloredFold', kind: 'img_photo' };
  }

  // 5. Video (wide ribbon banner)
  if (ext === 'mp4' || ext === 'm4v') {
    return { bannerColor: '#2c5ec7', accentColor: '#2c5ec7', bannerLabel: upperExt || 'MP4', borderColor: '#3f3f46', variant: 'ribbon', kind: 'mp4' };
  }
  if (ext === 'mkv') {
    return { bannerColor: '#731c6c', accentColor: '#731c6c', bannerLabel: 'MKV', borderColor: '#3f3f46', variant: 'ribbon', kind: 'mkv' };
  }
  if (ext === 'avi') {
    return { bannerColor: '#1c9296', accentColor: '#3f3f46', bannerLabel: 'AVI', borderColor: '#3f3f46', variant: 'ribbon', kind: 'avi' };
  }
  if (ext === 'mov') {
    return { bannerColor: '#2ca3eb', accentColor: '#2ca3eb', bannerLabel: 'MOV', borderColor: '#3f3f46', variant: 'ribbon', kind: 'mov' };
  }
  if (ext === 'wmv') {
    return { bannerColor: '#3c51b0', accentColor: '#3c51b0', bannerLabel: 'WMV', borderColor: '#3f3f46', variant: 'ribbon', kind: 'wmv' };
  }
  if (ext === 'webm' || ext === 'ogv') {
    return { bannerColor: '#068f68', accentColor: '#068f68', bannerLabel: upperExt || 'WEBM', borderColor: '#3f3f46', variant: 'ribbon', kind: 'webm' };
  }
  if (ext === 'flv') {
    return { bannerColor: '#c21b3d', accentColor: '#a61732', bannerLabel: 'FLV', borderColor: '#3f3f46', variant: 'ribbon', kind: 'flv' };
  }
  if (ext === '3gp') {
    return { bannerColor: '#eb9819', accentColor: '#d98311', bannerLabel: '3GP', borderColor: '#3f3f46', variant: 'ribbon', kind: '3gp' };
  }
  if (['mpeg', 'mpg', 'm2ts', 'mts'].includes(ext) || mime.startsWith('video/')) {
    return { bannerColor: '#2c5ec7', accentColor: '#2c5ec7', bannerLabel: upperExt || 'VIDEO', borderColor: '#3f3f46', variant: 'ribbon', kind: 'mp4' };
  }

  // 6. Audio
  if (ext === 'mp3') {
    return { bannerColor: '#2c58b6', accentColor: '#374151', bannerLabel: 'MP3', borderColor: '#2e3440', variant: 'coloredFold', kind: 'mp3' };
  }
  if (ext === 'wav') {
    return { bannerColor: '#529cd9', accentColor: '#2e3440', bannerLabel: 'WAV', borderColor: '#2e3440', variant: 'coloredFold', kind: 'wav' };
  }
  if (ext === 'flac') {
    return { bannerColor: '#1d7f76', accentColor: '#2e3440', bannerLabel: 'FLAC', borderColor: '#2e3440', variant: 'coloredFold', kind: 'flac' };
  }
  if (ext === 'aac') {
    return { bannerColor: '#5cc59e', accentColor: '#2e3440', bannerLabel: '.AAC', borderColor: '#2e3440', variant: 'coloredFold', kind: 'aac' };
  }
  if (ext === 'ogg') {
    return { bannerColor: '#77b842', accentColor: '#77b842', bannerLabel: '.OGG', borderColor: '#2e3440', variant: 'coloredFold', kind: 'ogg' };
  }
  if (ext === 'm4a') {
    return { bannerColor: '#9ec433', accentColor: '#2e3440', bannerLabel: '.M4A', borderColor: '#2e3440', variant: 'coloredFold', kind: 'm4a' };
  }
  if (ext === 'wma') {
    return { bannerColor: '#c7a022', accentColor: '#c7a022', bannerLabel: '.WMA', borderColor: '#2e3440', variant: 'coloredFold', kind: 'wma' };
  }
  if (ext === 'opus') {
    return { bannerColor: '#d4a62a', accentColor: '#374151', bannerLabel: '.OPUS', borderColor: '#2e3440', variant: 'coloredFold', kind: 'opus' };
  }
  if (mime.startsWith('audio/')) {
    return { bannerColor: '#2c58b6', accentColor: '#374151', bannerLabel: `.${upperExt}`, borderColor: '#2e3440', variant: 'coloredFold', kind: 'mp3' };
  }

  // 7. Archives
  if (ext === 'zip') {
    return { bannerColor: '#9e1d36', accentColor: '#9e1d36', bannerLabel: '.ZIP', borderColor: '#2e3440', variant: 'coloredFold', kind: 'zip' };
  }
  if (ext === 'rar' || mime.includes('x-rar')) {
    return { bannerColor: '#6e1b33', accentColor: '#8c223c', bannerLabel: 'RAR', borderColor: '#2e3440', variant: 'coloredFold', kind: 'rar' };
  }
  if (ext === '7z' || ext === '7zip' || mime.includes('x-7z')) {
    return { bannerColor: '#9c2176', accentColor: '#b8328e', bannerLabel: '7-ZIP', borderColor: '#2e3440', variant: 'coloredFold', kind: '7z' };
  }
  if (ext === 'tar') {
    return { bannerColor: '#563087', accentColor: '#2e3440', bannerLabel: '.TAR', borderColor: '#2e3440', variant: 'coloredFold', kind: 'tar' };
  }
  if (ext === 'gz' || ext === 'gzip') {
    return { bannerColor: '#224c91', accentColor: '#2c5ec7', bannerLabel: '.GZIP', borderColor: '#2e3440', variant: 'coloredFold', kind: 'gzip' };
  }
  if (ext === 'bz2' || ext === 'bzip2') {
    return { bannerColor: '#59a6e0', accentColor: '#2e3440', bannerLabel: 'BZIP2', borderColor: '#2e3440', variant: 'coloredFold', kind: 'bzip2' };
  }
  if (ext === 'xz') {
    return { bannerColor: '#4b6472', accentColor: '#4b6472', bannerLabel: '.XZ', borderColor: '#2e3440', variant: 'coloredFold', kind: 'xz' };
  }
  if (ext === 'zst' || ext === 'zstd' || ext === 'zstandard') {
    return { bannerColor: '#374151', accentColor: '#374151', bannerLabel: 'ZSTD', borderColor: '#2e3440', variant: 'coloredFold', kind: 'zstd' };
  }
  if (mime.includes('zip') || mime.includes('compressed')) {
    return { bannerColor: '#9e1d36', accentColor: '#9e1d36', bannerLabel: `.${upperExt}`, borderColor: '#2e3440', variant: 'coloredFold', kind: 'zip' };
  }

  // 8. Code & Programming (download_d0a6c9f4.jpg)
  if (ext === 'html' || ext === 'htm') {
    return { bannerColor: '#e34f26', accentColor: '#e34f26', bannerLabel: upperExt, borderColor: '#2e3440', variant: 'coloredFold', kind: 'html' };
  }
  if (ext === 'css' || ext === 'scss') {
    return { bannerColor: '#2665d0', accentColor: '#2665d0', bannerLabel: upperExt, borderColor: '#2e3440', variant: 'coloredFold', kind: 'css' };
  }
  if (ext === 'js' || ext === 'jsx' || ext === 'mjs') {
    return { bannerColor: '#f5df18', accentColor: '#1f2937', bannerLabel: upperExt, borderColor: '#2e3440', sheetFill: '#f5df18', bannerTextColor: '#1f2937', variant: 'coloredFold', kind: 'js' };
  }
  if (ext === 'ts' || ext === 'tsx') {
    return { bannerColor: '#2d64b3', accentColor: '#2d64b3', bannerLabel: upperExt, borderColor: '#2e3440', variant: 'coloredFold', kind: 'ts' };
  }
  if (ext === 'py' || ext === 'pyc') {
    return { bannerColor: '#1f4e78', accentColor: '#3776ab', bannerLabel: upperExt, borderColor: '#2e3440', variant: 'coloredFold', kind: 'py' };
  }
  if (ext === 'java' || ext === 'jar') {
    return { bannerColor: '#d92b20', accentColor: '#d92b20', bannerLabel: upperExt, borderColor: '#2e3440', variant: 'coloredFold', kind: 'java' };
  }
  if (ext === 'cpp' || ext === 'cc' || ext === 'cxx' || ext === 'cs') {
    return { bannerColor: '#1a5fa8', accentColor: '#1a5fa8', bannerLabel: upperExt, borderColor: '#2e3440', variant: 'coloredFold', kind: 'cpp' };
  }
  if (ext === 'c' || ext === 'h') {
    return { bannerColor: '#102a5c', accentColor: '#102a5c', bannerLabel: upperExt, borderColor: '#2e3440', variant: 'coloredFold', kind: 'c' };
  }
  if (ext === 'php') {
    return { bannerColor: '#686db3', accentColor: '#686db3', bannerLabel: 'PHP', borderColor: '#2e3440', variant: 'coloredFold', kind: 'php' };
  }
  if (ext === 'go') {
    return { bannerColor: '#00a3c4', accentColor: '#00a3c4', bannerLabel: 'GO', borderColor: '#2e3440', variant: 'coloredFold', kind: 'go' };
  }
  if (ext === 'rs') {
    return { bannerColor: '#e6580c', accentColor: '#e6580c', bannerLabel: 'RS', borderColor: '#2e3440', variant: 'coloredFold', kind: 'rs' };
  }
  if (ext === 'json') {
    return { bannerColor: '#786958', accentColor: '#786958', bannerLabel: 'JSON', borderColor: '#2e3440', variant: 'coloredFold', kind: 'json' };
  }
  if (ext === 'xml') {
    return { bannerColor: '#00897b', accentColor: '#00897b', bannerLabel: 'XML', borderColor: '#2e3440', variant: 'coloredFold', kind: 'xml' };
  }
  if (ext === 'sh') {
    return { bannerColor: '#526471', accentColor: '#526471', bannerLabel: 'SH', borderColor: '#2e3440', variant: 'coloredFold', kind: 'log' };
  }

  // 9. Installers & App Packages (download_d0a6c9f4.jpg)
  if (ext === 'exe') {
    return { bannerColor: '#0078d7', accentColor: '#0078d7', bannerLabel: 'EXE', borderColor: '#2e3440', variant: 'coloredFold', kind: 'exe' };
  }
  if (ext === 'msi') {
    return { bannerColor: '#00767b', accentColor: '#00767b', bannerLabel: 'MSI', borderColor: '#2e3440', variant: 'coloredFold', kind: 'msi' };
  }
  if (ext === 'apk') {
    return { bannerColor: '#7cb342', accentColor: '#7cb342', bannerLabel: 'APK', borderColor: '#2e3440', variant: 'coloredFold', kind: 'apk' };
  }
  if (ext === 'aab') {
    return { bannerColor: '#8bc34a', accentColor: '#8bc34a', bannerLabel: 'AAB', borderColor: '#2e3440', variant: 'coloredFold', kind: 'aab' };
  }
  if (ext === 'ipa') {
    return { bannerColor: '#5ea9dd', accentColor: '#5ea9dd', bannerLabel: 'IPA', borderColor: '#2e3440', variant: 'coloredFold', kind: 'ipa' };
  }
  if (ext === 'app' || ext === 'appimage') {
    return { bannerColor: '#007aff', accentColor: '#007aff', bannerLabel: ext === 'appimage' ? 'APPIMG' : 'APP', borderColor: '#2e3440', variant: 'coloredFold', kind: 'app' };
  }
  if (ext === 'deb') {
    return { bannerColor: '#b01438', accentColor: '#b01438', bannerLabel: 'DEB', borderColor: '#2e3440', variant: 'coloredFold', kind: 'deb' };
  }
  if (ext === 'rpm') {
    return { bannerColor: '#c9241b', accentColor: '#c9241b', bannerLabel: 'RPM', borderColor: '#2e3440', variant: 'coloredFold', kind: 'rpm' };
  }

  // 10. Databases & Backups (download_d0a6c9f4.jpg)
  if (ext === 'sql') {
    return { bannerColor: '#0d6efd', accentColor: '#0d6efd', bannerLabel: 'SQL', borderColor: '#2e3440', variant: 'coloredFold', kind: 'sql' };
  }
  if (ext === 'db') {
    return { bannerColor: '#00897b', accentColor: '#00897b', bannerLabel: 'DB', borderColor: '#2e3440', variant: 'coloredFold', kind: 'sql' };
  }
  if (ext === 'sqlite') {
    return { bannerColor: '#3a9ad9', accentColor: '#3a9ad9', bannerLabel: 'SQLITE', borderColor: '#2e3440', variant: 'coloredFold', kind: 'sqlite' };
  }
  if (ext === 'sqlite3') {
    return { bannerColor: '#116bb5', accentColor: '#116bb5', bannerLabel: 'SQLITE3', borderColor: '#2e3440', variant: 'coloredFold', kind: 'sqlite3' };
  }
  if (ext === 'mdb') {
    return { bannerColor: '#9c2136', accentColor: '#9c2136', bannerLabel: 'MDB', borderColor: '#2e3440', variant: 'coloredFold', kind: 'mdb' };
  }
  if (ext === 'accdb') {
    return { bannerColor: '#7f1d1d', accentColor: '#7f1d1d', bannerLabel: 'ACCDB', borderColor: '#2e3440', variant: 'coloredFold', kind: 'table_db' };
  }
  if (ext === 'dbf') {
    return { bannerColor: '#6a1b9a', accentColor: '#6a1b9a', bannerLabel: 'DBF', borderColor: '#2e3440', variant: 'coloredFold', kind: 'table_db' };
  }
  if (ext === 'bak') {
    return { bannerColor: '#16a34a', accentColor: '#16a34a', bannerLabel: 'BAK', borderColor: '#2e3440', variant: 'coloredFold', kind: 'bak' };
  }

  // 11. Creative Design, 3D & CAD (image_601cd139_ca95d83b.jpg)
  if (ext === 'psd') {
    return { bannerColor: '#1e73e8', accentColor: '#1e73e8', bannerLabel: 'PSD', borderColor: '#1d4ed8', variant: 'coloredFold', kind: 'psd' };
  }
  if (ext === 'ai') {
    return { bannerColor: '#d95f02', accentColor: '#d95f02', bannerLabel: 'AI', borderColor: '#9a3412', variant: 'coloredFold', kind: 'ai' };
  }
  if (ext === 'sketch') {
    return { bannerColor: '#e59e12', accentColor: '#f59e0b', bannerLabel: 'SKETCH', borderColor: '#a16207', variant: 'coloredFold', kind: 'sketch' };
  }
  if (ext === 'fig') {
    return { bannerColor: '#8348d9', accentColor: '#8348d9', bannerLabel: 'FIG', borderColor: '#4c1d95', variant: 'coloredFold', kind: 'fig' };
  }
  if (ext === 'blend') {
    return { bannerColor: '#d96b16', accentColor: '#d96b16', bannerLabel: 'BLEND', borderColor: '#9a3412', variant: 'coloredFold', kind: 'blend' };
  }
  if (ext === 'obj') {
    return { bannerColor: '#0e857c', accentColor: '#0e857c', bannerLabel: 'OBJ', borderColor: '#115e59', variant: 'coloredFold', kind: 'obj' };
  }
  if (ext === 'fbx') {
    return { bannerColor: '#0097a7', accentColor: '#0097a7', bannerLabel: 'FBX', borderColor: '#155e75', variant: 'coloredFold', kind: 'fbx' };
  }
  if (ext === 'stl') {
    return { bannerColor: '#37419e', accentColor: '#37419e', bannerLabel: 'STL', borderColor: '#312e81', variant: 'coloredFold', kind: 'stl' };
  }
  if (ext === 'step') {
    return { bannerColor: '#4e6d8a', accentColor: '#4e6d8a', bannerLabel: 'STEP', borderColor: '#334155', variant: 'coloredFold', kind: 'step' };
  }
  if (ext === 'stp') {
    return { bannerColor: '#517194', accentColor: '#517194', bannerLabel: 'STP', borderColor: '#334155', variant: 'coloredFold', kind: 'stp' };
  }
  if (ext === 'dwg') {
    return { bannerColor: '#c62828', accentColor: '#c62828', bannerLabel: 'DWG', borderColor: '#7f1d1d', variant: 'coloredFold', kind: 'dwg' };
  }
  if (ext === 'dxf') {
    return { bannerColor: '#7b1212', accentColor: '#7b1212', bannerLabel: 'DXF', borderColor: '#450a0a', variant: 'coloredFold', kind: 'dxf' };
  }

  // 12. E-Books (image_601cd139_ca95d83b.jpg)
  if (ext === 'epub') {
    return { bannerColor: '#78b824', accentColor: '#78b824', bannerLabel: 'EPUB', borderColor: '#365314', variant: 'coloredFold', kind: 'epub' };
  }
  if (ext === 'mobi') {
    return { bannerColor: '#009944', accentColor: '#009944', bannerLabel: 'MOBI', borderColor: '#14532d', variant: 'coloredFold', kind: 'mobi' };
  }
  if (ext === 'azw') {
    return { bannerColor: '#e68a14', accentColor: '#e68a14', bannerLabel: 'AZW', borderColor: '#92400e', variant: 'coloredFold', kind: 'azw' };
  }
  if (ext === 'azw3') {
    return { bannerColor: '#c45908', accentColor: '#c45908', bannerLabel: 'AZW3', borderColor: '#7c2d12', variant: 'coloredFold', kind: 'azw3' };
  }
  if (ext === 'fb2') {
    return { bannerColor: '#007f73', accentColor: '#007f73', bannerLabel: 'FB2', borderColor: '#134e4a', variant: 'coloredFold', kind: 'fb2' };
  }
  if (ext === 'djvu') {
    return { bannerColor: '#7c8f32', accentColor: '#7c8f32', bannerLabel: 'DJVU', borderColor: '#3f6212', variant: 'coloredFold', kind: 'djvu' };
  }

  // 13. Fonts (image_601cd139_ca95d83b.jpg)
  if (ext === 'ttf') {
    return { bannerColor: '#7e22ce', accentColor: '#7e22ce', bannerLabel: 'TTF', borderColor: '#4c1d95', variant: 'coloredFold', kind: 'ttf' };
  }
  if (ext === 'otf') {
    return { bannerColor: '#8e24aa', accentColor: '#8e24aa', bannerLabel: 'OTF', borderColor: '#581c87', variant: 'coloredFold', kind: 'otf' };
  }
  if (ext === 'woff') {
    return { bannerColor: '#c2185b', accentColor: '#c2185b', bannerLabel: 'WOFF', borderColor: '#831843', variant: 'coloredFold', kind: 'woff' };
  }
  if (ext === 'woff2') {
    return { bannerColor: '#ad1457', accentColor: '#ad1457', bannerLabel: 'WOFF2', borderColor: '#831843', variant: 'coloredFold', kind: 'woff2' };
  }
  if (ext === 'eot') {
    return { bannerColor: '#4527a0', accentColor: '#4527a0', bannerLabel: 'EOT', borderColor: '#312e81', variant: 'coloredFold', kind: 'eot' };
  }

  // 14. Disk & VM Images (image_601cd139_ca95d83b.jpg)
  if (ext === 'iso') {
    return { bannerColor: '#5f788c', accentColor: '#5f788c', bannerLabel: 'ISO', borderColor: '#334155', variant: 'coloredFold', kind: 'iso' };
  }
  if (ext === 'img') {
    return { bannerColor: '#2478d6', accentColor: '#2478d6', bannerLabel: 'IMG', borderColor: '#1e40af', variant: 'coloredFold', kind: 'img_disk' };
  }
  if (ext === 'dmg') {
    return { bannerColor: '#2a8ce0', accentColor: '#2a8ce0', bannerLabel: 'DMG', borderColor: '#0369a1', variant: 'coloredFold', kind: 'dmg' };
  }
  if (ext === 'vhd') {
    return { bannerColor: '#003366', accentColor: '#003366', bannerLabel: 'VHD', borderColor: '#0f172a', variant: 'coloredFold', kind: 'vhd' };
  }
  if (ext === 'vhdx') {
    return { bannerColor: '#1546a8', accentColor: '#1546a8', bannerLabel: 'VHDX', borderColor: '#1e3a8a', variant: 'coloredFold', kind: 'vhdx' };
  }
  if (ext === 'vmdk') {
    return { bannerColor: '#0284c7', accentColor: '#0284c7', bannerLabel: 'VMDK', borderColor: '#075985', variant: 'coloredFold', kind: 'vmdk' };
  }

  // 15. Config, Logs, Security & Torrent (image_601cd139_ca95d83b.jpg)
  if (ext === 'log') {
    return { bannerColor: '#526471', accentColor: '#526471', bannerLabel: 'LOG', borderColor: '#334155', variant: 'coloredFold', kind: 'log' };
  }
  if (ext === 'ini') {
    return { bannerColor: '#4b5563', accentColor: '#4b5563', bannerLabel: 'INI', borderColor: '#374151', variant: 'coloredFold', kind: 'ini' };
  }
  if (ext === 'cfg') {
    return { bannerColor: '#496d89', accentColor: '#496d89', bannerLabel: 'CFG', borderColor: '#334155', variant: 'coloredFold', kind: 'cfg' };
  }
  if (ext === 'conf') {
    return { bannerColor: '#1f2937', accentColor: '#1f2937', bannerLabel: 'CONF', borderColor: '#111827', variant: 'coloredFold', kind: 'conf' };
  }
  if (ext === 'yaml') {
    return { bannerColor: '#9e1231', accentColor: '#9e1231', bannerLabel: 'YAML', borderColor: '#7f1d1d', variant: 'coloredFold', kind: 'yaml' };
  }
  if (ext === 'yml') {
    return { bannerColor: '#e04826', accentColor: '#e04826', bannerLabel: 'YML', borderColor: '#9a3412', variant: 'coloredFold', kind: 'yml' };
  }
  if (ext === 'toml') {
    return { bannerColor: '#b45a14', accentColor: '#b45a14', bannerLabel: 'TOML', borderColor: '#7c2d12', variant: 'coloredFold', kind: 'toml' };
  }
  if (ext === 'env') {
    return { bannerColor: '#006e2e', accentColor: '#006e2e', bannerLabel: 'ENV', borderColor: '#14532d', variant: 'coloredFold', kind: 'env' };
  }
  if (ext === 'pem') {
    return { bannerColor: '#bfa123', accentColor: '#bfa123', bannerLabel: 'PEM', borderColor: '#854d0e', variant: 'coloredFold', kind: 'pem' };
  }
  if (ext === 'crt') {
    return { bannerColor: '#b8860b', accentColor: '#b8860b', bannerLabel: 'CRT', borderColor: '#854d0e', variant: 'coloredFold', kind: 'crt' };
  }
  if (ext === 'cer') {
    return { bannerColor: '#d4a22a', accentColor: '#d4a22a', bannerLabel: 'CER', borderColor: '#a16207', variant: 'coloredFold', kind: 'cer' };
  }
  if (ext === 'torrent' || mime.includes('bittorrent')) {
    return { bannerColor: '#2e9e3e', accentColor: '#2e9e3e', bannerLabel: 'TORRENT', borderColor: '#166534', variant: 'coloredFold', kind: 'torrent' };
  }

  return { bannerColor: '#64748b', accentColor: '#64748b', bannerLabel: upperExt, borderColor: '#737373', variant: 'doc', kind: 'generic' };
}

/**
 * Crisp Document, Media, Code, Installer, Database, Design, 3D & System Format Icon Component
 * matching all uploaded reference icon sheets.
 */
const FileDocIconComponent: React.FC<FileDocIconProps> = ({
  fileName,
  mimeType,
  className = '',
  size = 'md'
}) => {
  const { currentLang } = useLanguage();
  const info = getDocumentTypeInfo(fileName, mimeType, currentLang);
  const style = getFormatVisualStyle(info.ext, mimeType);

  const sizeClasses = {
    sm: 'w-9 h-9',
    md: 'w-12 h-12 sm:w-14 sm:h-14',
    lg: 'w-16 h-16 sm:w-[70px] sm:h-[70px]',
    hero: 'w-20 h-20 sm:w-24 sm:h-24',
  }[size];

  const len = style.bannerLabel.length;
  const bannerFontSize =
    len >= 7 ? 6.4 : len === 6 ? 7.4 : len === 5 ? 8.6 : len === 4 ? 10.0 : 11.6;

  const renderInnerGraphic = () => {
    switch (style.kind) {
      // --- DOCUMENTS ---
      case 'pdf':
        return (
          <path
            d="M31.6 13.5 C30.5 13.5 30.1 15.2 31.1 19 C32.1 22.8 35.6 27.9 40.3 30.2 C42.8 31.4 43 29.1 41 28 C38.5 26.6 31.6 28.1 26.5 31 C23 33 21 35 22.4 36.1 C23.9 37.2 27.3 33.7 29.6 28.2 C31.6 23.4 32.8 16.9 32.3 14.4 C32.1 13.8 31.9 13.5 31.6 13.5 Z"
            fill="none" stroke="#dc2626" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"
          />
        );
      case 'doc':
        return (
          <>
            <text x="23.5" y="30.5" textAnchor="middle" fill="#569cd6" fontSize="14.5" fontWeight="900" fontFamily="system-ui, -apple-system, sans-serif">W</text>
            <rect x="17" y="32.5" width="13" height="2" rx="1" fill="#569cd6" />
            <rect x="33.5" y="19.5" width="12.5" height="2.4" rx="1.2" fill="#737373" />
            <rect x="33.5" y="25" width="12.5" height="2.4" rx="1.2" fill="#737373" />
            <rect x="33.5" y="30.5" width="12.5" height="2.4" rx="1.2" fill="#737373" />
            <rect x="17" y="36.2" width="29" height="2.4" rx="1.2" fill="#737373" />
          </>
        );
      case 'docx':
        return (
          <>
            <text x="24" y="34" textAnchor="middle" fill="#1546a8" fontSize="19" fontWeight="900" fontFamily="system-ui, -apple-system, sans-serif">W</text>
            <rect x="35" y="19" width="11.5" height="2.5" rx="1.25" fill="#1546a8" />
            <rect x="35" y="24" width="11.5" height="2.5" rx="1.25" fill="#1546a8" />
            <rect x="35" y="29" width="11.5" height="2.5" rx="1.25" fill="#1546a8" />
            <rect x="35" y="34" width="11.5" height="2.5" rx="1.25" fill="#1546a8" />
          </>
        );
      case 'txt':
        return (
          <>
            <rect x="17.5" y="19" width="29" height="2.6" rx="1.3" fill="#7b8085" />
            <rect x="17.5" y="24.2" width="29" height="2.6" rx="1.3" fill="#7b8085" />
            <rect x="17.5" y="29.4" width="29" height="2.6" rx="1.3" fill="#7b8085" />
            <rect x="17.5" y="34.6" width="20" height="2.6" rx="1.3" fill="#7b8085" />
          </>
        );
      case 'rtf':
        return (
          <>
            <text x="24" y="35" textAnchor="middle" fill="#9333ea" fontSize="18" fontWeight="900" fontFamily="system-ui, -apple-system, sans-serif">A</text>
            <path d="M43 17 L45.5 19.5 L37.5 29 L35 26.5 Z" fill="#9333ea" />
            <path d="M34.6 27 C32.6 28.2 32.5 31.2 31 33 C32.8 33.8 35.8 33 36.8 30.8 Z" fill="#9333ea" />
          </>
        );
      case 'odt':
        return (
          <>
            <path d="M27.5 16 H38.5 L43 20.5 V35.5 A1.5 1.5 0 0 1 41.5 37 H27.5 Z" fill="#ffffff" stroke="#009c72" strokeWidth="2" strokeLinejoin="round" />
            <path d="M38.5 16 L43 20.5 H38.5 Z" fill="#009c72" />
            <path d="M20.5 19.5 L31 16.5 V38.5 L20.5 35.5 Z" fill="#009c72" stroke="#009c72" strokeWidth="1.5" strokeLinejoin="round" />
          </>
        );
      case 'pages':
        return (
          <>
            <path d="M32 14.5 L24.5 27.5 L27 33 H37 L39.5 27.5 Z" fill="none" stroke="#f59e0b" strokeWidth="2.1" strokeLinejoin="round" />
            <line x1="32" y1="15" x2="32" y2="24" stroke="#f59e0b" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="32" cy="25.5" r="1.7" fill="#f59e0b" />
            <rect x="26.5" y="34.5" width="11" height="3.2" rx="0.8" fill="#f59e0b" />
          </>
        );

      // --- SPREADSHEETS ---
      case 'xls':
      case 'xlsx': {
        const c = style.accentColor;
        return (
          <>
            <rect x="30" y="19" width="16" height="17" rx="1" fill="#ffffff" stroke={c} strokeWidth="1.6" />
            <line x1="30" y1="23.2" x2="46" y2="23.2" stroke={c} strokeWidth="1.3" />
            <line x1="30" y1="27.5" x2="46" y2="27.5" stroke={c} strokeWidth="1.3" />
            <line x1="30" y1="31.8" x2="46" y2="31.8" stroke={c} strokeWidth="1.3" />
            <line x1="38" y1="19" x2="38" y2="36" stroke={c} strokeWidth="1.3" />
            <polygon points="17.5,18 33.5,16 33.5,39 17.5,37" fill={c} />
            <text x="25.5" y="32" textAnchor="middle" fill="#ffffff" fontSize="12.5" fontWeight="800" fontFamily="system-ui, -apple-system, sans-serif">X</text>
          </>
        );
      }
      case 'csv':
        return (
          <>
            <rect x="17.5" y="17.5" width="29" height="20" rx="2" fill="#ffffff" stroke="#1e787b" strokeWidth="1.8" />
            <path d="M17.5 19.5 A2 2 0 0 1 19.5 17.5 H44.5 A2 2 0 0 1 46.5 19.5 V23.5 H17.5 Z" fill="#1e787b" />
            <line x1="17.5" y1="28" x2="37.5" y2="28" stroke="#1e787b" strokeWidth="1.5" />
            <line x1="17.5" y1="32.5" x2="37.5" y2="32.5" stroke="#1e787b" strokeWidth="1.5" />
            <line x1="27.5" y1="23.5" x2="27.5" y2="37.5" stroke="#1e787b" strokeWidth="1.5" />
            <line x1="37.5" y1="23.5" x2="37.5" y2="37.5" stroke="#1e787b" strokeWidth="1.5" />
            <text x="42" y="33.5" textAnchor="middle" fill="#1e787b" fontSize="15" fontWeight="900" fontFamily="Georgia, serif">,</text>
          </>
        );
      case 'ods':
        return (
          <>
            <path d="M21 15.5 H37.5 L43 21 V37.5 A1.5 1.5 0 0 1 41.5 39 H21 A1.5 1.5 0 0 1 19.5 37.5 V17 A1.5 1.5 0 0 1 21 15.5 Z" fill="#ffffff" stroke="#00a36c" strokeWidth="2" strokeLinejoin="round" />
            <path d="M37.5 15.5 L43 21 H37.5 Z" fill="#00a36c" />
            <rect x="24" y="30" width="3" height="5" fill="#00a36c" />
            <rect x="28.5" y="26.5" width="3" height="8.5" fill="#00a36c" />
            <rect x="33" y="28.5" width="3" height="6.5" fill="#00a36c" />
            <rect x="37.5" y="24" width="3" height="11" fill="#00a36c" />
          </>
        );
      case 'tsv':
        return (
          <>
            <path d="M26 16.5 H38.5 L42.5 20.5 V34 H26 Z" fill="#ffffff" stroke="#2473b8" strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M21.5 19.5 H34 L38 23.5 V37 H21.5 Z" fill="#ffffff" stroke="#2473b8" strokeWidth="1.8" strokeLinejoin="round" />
            <path d="M34 19.5 L38 23.5 H34 Z" fill="#2473b8" />
            <path d="M16.5 24 H24 V21.8 L28.8 25.4 L24 29 V26.8 H16.5 Z" fill="#2473b8" />
            <path d="M28.5 31.8 H21 V29.6 L16.2 33.2 L21 36.8 V34.6 H28.5 Z" fill="#2473b8" />
          </>
        );

      // --- PRESENTATIONS ---
      case 'ppt':
      case 'pptx': {
        const c = style.accentColor;
        return (
          <>
            <rect x="30" y="19" width="16" height="17" rx="1" fill="#ffffff" stroke={c} strokeWidth="1.6" />
            <circle cx="38" cy="24.5" r="3.6" fill="none" stroke={c} strokeWidth="1.5" />
            <path d="M38 24.5 L38 20.9 A3.6 3.6 0 0 1 41.6 24.5 Z" fill={c} />
            <line x1="33" y1="30.8" x2="43.5" y2="30.8" stroke={c} strokeWidth="1.5" strokeLinecap="round" />
            <line x1="33" y1="33.5" x2="43.5" y2="33.5" stroke={c} strokeWidth="1.5" strokeLinecap="round" />
            <polygon points="17.5,18 33.5,16 33.5,39 17.5,37" fill={c} />
            <text x="25.5" y="32" textAnchor="middle" fill="#ffffff" fontSize="12.5" fontWeight="800" fontFamily="system-ui, -apple-system, sans-serif">P</text>
          </>
        );
      }
      case 'odp':
        return (
          <>
            <line x1="21" y1="18.5" x2="43" y2="18.5" stroke="#e59417" strokeWidth="2.8" strokeLinecap="round" />
            <rect x="22.5" y="19.5" width="19" height="13.5" rx="1.2" fill="#ffffff" stroke="#e59417" strokeWidth="2" />
            <rect x="26" y="27.5" width="2.6" height="3.2" fill="#e59417" />
            <rect x="30.7" y="25" width="2.6" height="5.7" fill="#e59417" />
            <rect x="35.4" y="22.5" width="2.6" height="8.2" fill="#e59417" />
            <line x1="32" y1="33" x2="26.5" y2="38.5" stroke="#e59417" strokeWidth="2" strokeLinecap="round" />
            <line x1="32" y1="33" x2="37.5" y2="38.5" stroke="#e59417" strokeWidth="2" strokeLinecap="round" />
          </>
        );
      case 'key':
        return (
          <>
            <rect x="31" y="16" width="2" height="2.8" fill="#178ad6" />
            <polygon points="22.5,18.8 41.5,18.8 44.5,29 19.5,29" fill="#178ad6" />
            <line x1="25.5" y1="22.5" x2="36" y2="22.5" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="25.5" y1="25.5" x2="32.5" y2="25.5" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" />
            <rect x="30.8" y="29" width="2.4" height="7.5" fill="#178ad6" />
            <rect x="25.5" y="36" width="13" height="2.4" rx="1.2" fill="#178ad6" />
          </>
        );

      // --- IMAGES ---
      case 'img_photo': {
        const c = style.accentColor;
        return (
          <>
            <rect x="19" y="18.5" width="26" height="18.5" rx="2.5" fill="#ffffff" stroke={c} strokeWidth="2.1" />
            <circle cx="38.5" cy="23.8" r="2.2" fill={c} />
            <path d="M21 35 L28.5 26.5 L34.5 32 L38 29 L43 35 Z" fill={c} />
          </>
        );
      }
      case 'png':
        return (
          <>
            <rect x="21" y="17.5" width="22" height="20" rx="3" fill="#e2e8f0" stroke="#14968c" strokeWidth="2.2" />
            <rect x="23" y="19.5" width="4.5" height="4" fill="#ffffff" />
            <rect x="32" y="19.5" width="4.5" height="4" fill="#ffffff" />
            <rect x="27.5" y="23.5" width="4.5" height="4" fill="#ffffff" />
            <rect x="36.5" y="23.5" width="4.5" height="4" fill="#ffffff" />
            <rect x="23" y="27.5" width="4.5" height="4" fill="#ffffff" />
            <rect x="32" y="27.5" width="4.5" height="4" fill="#ffffff" />
            <rect x="27.5" y="31.5" width="4.5" height="4" fill="#ffffff" />
            <rect x="36.5" y="31.5" width="4.5" height="4" fill="#ffffff" />
          </>
        );
      case 'gif':
        return (
          <>
            <rect x="18" y="19.5" width="28" height="16.5" rx="2" fill="#ffffff" stroke="#8b409c" strokeWidth="2" />
            <line x1="22" y1="19.5" x2="22" y2="36" stroke="#8b409c" strokeWidth="1.5" />
            <line x1="42" y1="19.5" x2="42" y2="36" stroke="#8b409c" strokeWidth="1.5" />
            <rect x="19.3" y="21.5" width="1.5" height="2" fill="#8b409c" />
            <rect x="19.3" y="26.8" width="1.5" height="2" fill="#8b409c" />
            <rect x="19.3" y="32" width="1.5" height="2" fill="#8b409c" />
            <rect x="43.2" y="21.5" width="1.5" height="2" fill="#8b409c" />
            <rect x="43.2" y="26.8" width="1.5" height="2" fill="#8b409c" />
            <rect x="43.2" y="32" width="1.5" height="2" fill="#8b409c" />
            <polygon points="29.5,24 29.5,31.5 36.2,27.75" fill="#8b409c" />
          </>
        );
      case 'webp':
        return (
          <>
            <circle cx="26.5" cy="25.5" r="7.5" fill="none" stroke="#3c4b96" strokeWidth="1.6" />
            <ellipse cx="26.5" cy="25.5" rx="3.5" ry="7.5" fill="none" stroke="#3c4b96" strokeWidth="1.4" />
            <line x1="19" y1="25.5" x2="34" y2="25.5" stroke="#3c4b96" strokeWidth="1.4" />
            <rect x="29" y="25" width="16.5" height="12" rx="1.6" fill="#ffffff" stroke="#3c4b96" strokeWidth="1.8" />
            <circle cx="41.5" cy="28.3" r="1.4" fill="#3c4b96" />
            <path d="M30.8 35.5 L35 30 L38.5 33.5 L40.5 31.8 L43.8 35.5 Z" fill="#3c4b96" />
          </>
        );
      case 'svg':
        return (
          <>
            <line x1="20" y1="21.5" x2="44" y2="21.5" stroke="#f5841f" strokeWidth="1.8" />
            <path d="M22.5 34 C22.5 24 41.5 24 41.5 34" fill="none" stroke="#f5841f" strokeWidth="2.1" />
            <circle cx="20" cy="21.5" r="1.7" fill="#f5841f" />
            <circle cx="44" cy="21.5" r="1.7" fill="#f5841f" />
            <rect x="30" y="19.5" width="4" height="4" fill="#ffffff" stroke="#f5841f" strokeWidth="1.6" />
            <rect x="20.8" y="32.5" width="3.5" height="3.5" fill="#ffffff" stroke="#f5841f" strokeWidth="1.6" />
            <rect x="39.8" y="32.5" width="3.5" height="3.5" fill="#ffffff" stroke="#f5841f" strokeWidth="1.6" />
          </>
        );
      case 'bmp':
        return (
          <>
            <rect x="20.5" y="17.5" width="5" height="5" fill="#475569" />
            <rect x="26.5" y="17.5" width="5" height="5" fill="#64748b" />
            <rect x="32.5" y="17.5" width="5" height="5" fill="#334155" />
            <rect x="38.5" y="17.5" width="5" height="5" fill="#94a3b8" />
            <rect x="20.5" y="23.5" width="5" height="5" fill="#94a3b8" />
            <rect x="26.5" y="23.5" width="5" height="5" fill="#334155" />
            <rect x="32.5" y="23.5" width="5" height="5" fill="#64748b" />
            <rect x="38.5" y="23.5" width="5" height="5" fill="#cbd5e1" />
            <rect x="20.5" y="29.5" width="5" height="5" fill="#475569" />
            <rect x="26.5" y="29.5" width="5" height="5" fill="#94a3b8" />
            <rect x="32.5" y="29.5" width="5" height="5" fill="#475569" />
            <rect x="38.5" y="29.5" width="5" height="5" fill="#64748b" />
          </>
        );
      case 'tiff': {
        const c = style.accentColor;
        return (
          <>
            <rect x="23.5" y="17.5" width="21" height="15" rx="2" fill="#ffffff" stroke={c} strokeWidth="1.8" />
            <rect x="19" y="21.5" width="21" height="15" rx="2" fill="#ffffff" stroke={c} strokeWidth="1.9" />
            <circle cx="34.5" cy="25.8" r="1.8" fill={c} />
            <path d="M21 34.8 L27 28 L31.5 32.5 L34.5 29.8 L38.5 34.8 Z" fill={c} />
          </>
        );
      }
      case 'heic':
        return (
          <>
            <path d="M21 22 V19 H24 M40 19 H43 V22 M21 33 V36 H24 M40 36 H43 V33" fill="none" stroke="#9c216e" strokeWidth="1.7" strokeLinecap="round" />
            <rect x="26.5" y="17.5" width="11" height="20" rx="2" fill="#9c216e" />
            <rect x="28" y="20" width="8" height="14" rx="0.8" fill="#ffffff" />
            <rect x="29.3" y="24.5" width="5.4" height="4" rx="0.8" fill="#9c216e" />
            <circle cx="32" cy="26.5" r="1.1" fill="#ffffff" />
          </>
        );
      case 'heif':
        return (
          <>
            <rect x="26" y="17.5" width="12" height="20" rx="2" fill="#e8548d" />
            <rect x="27.5" y="20" width="9" height="14" rx="0.8" fill="#ffffff" />
            <rect x="29.2" y="24.5" width="5.6" height="4" rx="0.8" fill="#e8548d" />
            <circle cx="32" cy="26.5" r="1.1" fill="#ffffff" />
          </>
        );
      case 'ico':
        return (
          <>
            <circle cx="32" cy="27.5" r="9.2" fill="#c9981c" stroke="#c9981c" strokeWidth="1.8" strokeDasharray="3.2 1.6" />
            <circle cx="32" cy="27.5" r="7.5" fill="#c9981c" />
            <polygon points="32,21.8 33.7,25.5 37.8,26 34.8,28.8 35.6,32.8 32,30.9 28.4,32.8 29.2,28.8 26.2,26 30.3,25.5" fill="#ffffff" />
          </>
        );
      case 'raw':
        return (
          <>
            <circle cx="32" cy="27.5" r="9" fill="#c81e45" />
            <polygon points="32,24.5 34.6,26 34.6,29 32,30.5 29.4,29 29.4,26" fill="#ffffff" />
            <line x1="29.4" y1="26" x2="34.5" y2="18.8" stroke="#ffffff" strokeWidth="1.2" />
            <line x1="34.6" y1="26" x2="40.8" y2="26" stroke="#ffffff" strokeWidth="1.2" />
            <line x1="34.6" y1="29" x2="37.5" y2="35.5" stroke="#ffffff" strokeWidth="1.2" />
            <line x1="32" y1="30.5" x2="29.2" y2="36.2" stroke="#ffffff" strokeWidth="1.2" />
            <line x1="29.4" y1="29" x2="23.2" y2="29" stroke="#ffffff" strokeWidth="1.2" />
            <line x1="29.4" y1="26" x2="26.5" y2="19.5" stroke="#ffffff" strokeWidth="1.2" />
          </>
        );
      case 'camera_raw': {
        const c = style.accentColor;
        return (
          <>
            <path d="M26 21 H38 L39.5 23.2 H43.5 A2 2 0 0 1 45.5 25.2 V34.8 A2 2 0 0 1 43.5 36.8 H20.5 A2 2 0 0 1 18.5 34.8 V25.2 A2 2 0 0 1 20.5 23.2 H24.5 Z" fill={c} />
            <circle cx="32" cy="30" r="4.5" fill="none" stroke="#ffffff" strokeWidth="1.7" />
          </>
        );
      }

      // --- VIDEO ---
      case 'mp4':
      case 'avi': {
        const c = style.accentColor;
        return (
          <>
            <rect x="18" y="19" width="28" height="17" rx="1.8" fill={c} />
            <rect x="19.8" y="20.6" width="2" height="2" fill="#ffffff" />
            <rect x="19.8" y="24.4" width="2" height="2" fill="#ffffff" />
            <rect x="19.8" y="28.2" width="2" height="2" fill="#ffffff" />
            <rect x="19.8" y="32" width="2" height="2" fill="#ffffff" />
            <rect x="42.2" y="20.6" width="2" height="2" fill="#ffffff" />
            <rect x="42.2" y="24.4" width="2" height="2" fill="#ffffff" />
            <rect x="42.2" y="28.2" width="2" height="2" fill="#ffffff" />
            <rect x="42.2" y="32" width="2" height="2" fill="#ffffff" />
            <rect x="23.5" y="20.8" width="17" height="13.4" rx="1" fill="#ffffff" />
            <polygon points="29.5,23.8 29.5,31.2 35.8,27.5" fill={c} />
          </>
        );
      }
      case 'mkv':
        return (
          <>
            <rect x="20" y="24.5" width="24" height="12.5" rx="1.5" fill="#731c6c" />
            <line x1="22" y1="28.5" x2="42" y2="28.5" stroke="#ffffff" strokeWidth="1.2" />
            <line x1="32" y1="28.5" x2="32" y2="35" stroke="#ffffff" strokeWidth="1.2" />
            <g transform="rotate(-12 20 24.5)">
              <rect x="20" y="19.5" width="24" height="4.2" rx="1" fill="#731c6c" />
              <line x1="25" y1="19.5" x2="23" y2="23.7" stroke="#ffffff" strokeWidth="1.6" />
              <line x1="31" y1="19.5" x2="29" y2="23.7" stroke="#ffffff" strokeWidth="1.6" />
              <line x1="37" y1="19.5" x2="35" y2="23.7" stroke="#ffffff" strokeWidth="1.6" />
            </g>
          </>
        );
      case 'mov':
        return (
          <>
            <circle cx="32" cy="27.5" r="8.5" fill="none" stroke="#2ca3eb" strokeWidth="4" />
            <line x1="32" y1="27.5" x2="40" y2="35.5" stroke="#2ca3eb" strokeWidth="3.5" strokeLinecap="round" />
            <line x1="32" y1="27.5" x2="36.5" y2="23" stroke="#2ca3eb" strokeWidth="2.5" strokeLinecap="round" />
          </>
        );
      case 'wmv':
        return (
          <>
            <rect x="19" y="19" width="26" height="17" rx="2" fill="#ffffff" stroke="#3c51b0" strokeWidth="2" />
            <line x1="19" y1="23.5" x2="45" y2="23.5" stroke="#3c51b0" strokeWidth="1.6" />
            <circle cx="37.5" cy="21.2" r="0.9" fill="#3c51b0" />
            <circle cx="40.2" cy="21.2" r="0.9" fill="#3c51b0" />
            <circle cx="42.9" cy="21.2" r="0.9" fill="#3c51b0" />
            <polygon points="29.5,26 29.5,33.5 36.2,29.75" fill="#3c51b0" />
          </>
        );
      case 'webm':
        return (
          <>
            <circle cx="29.5" cy="27" r="8.5" fill="none" stroke="#068f68" strokeWidth="1.7" />
            <ellipse cx="29.5" cy="27" rx="4" ry="8.5" fill="none" stroke="#068f68" strokeWidth="1.5" />
            <line x1="21" y1="27" x2="38" y2="27" stroke="#068f68" strokeWidth="1.5" />
            <circle cx="38.5" cy="31.5" r="5.5" fill="#068f68" stroke="#ffffff" strokeWidth="1.4" />
            <polygon points="37,29.2 37,33.8 41.2,31.5" fill="#ffffff" />
          </>
        );
      case 'flv':
        return <polygon points="34.5,16 25.5,28.5 31.5,28.5 29,38.5 39,25.5 32.8,25.5" fill="#a61732" />;
      case '3gp':
        return (
          <>
            <rect x="25.5" y="17.5" width="13" height="20.5" rx="2" fill="#d98311" />
            <rect x="27" y="20" width="10" height="14.5" rx="0.8" fill="#ffffff" />
            <polygon points="30.2,24.2 30.2,30.2 35.2,27.2" fill="#d98311" />
          </>
        );

      // --- AUDIO ---
      case 'mp3':
        return (
          <>
            <path d="M23 28.5 V26.5 A9 9 0 0 1 41 26.5 V28.5" fill="none" stroke="#2e3440" strokeWidth="2.1" strokeLinecap="round" />
            <rect x="20.5" y="27" width="3.8" height="7" rx="1.6" fill="#4b5563" stroke="#2e3440" strokeWidth="1.4" />
            <rect x="39.7" y="27" width="3.8" height="7" rx="1.6" fill="#4b5563" stroke="#2e3440" strokeWidth="1.4" />
          </>
        );
      case 'wav':
        return (
          <path d="M18.5 27.5 Q20.5 31 22.5 27.5 T26.5 23.5 T30.5 31.5 T34.5 24 T38.5 28.5 T44.5 27" fill="none" stroke="#2e3440" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        );
      case 'flac':
        return (
          <>
            <path d="M22.5 28 V26.5 A9.5 9.5 0 0 1 41.5 26.5 V28" fill="none" stroke="#2e3440" strokeWidth="2.1" strokeLinecap="round" />
            <rect x="20" y="26.5" width="4" height="7.5" rx="1.7" fill="#4b5563" stroke="#2e3440" strokeWidth="1.4" />
            <rect x="40" y="26.5" width="4" height="7.5" rx="1.7" fill="#4b5563" stroke="#2e3440" strokeWidth="1.4" />
            <text x="32" y="30" textAnchor="middle" fill="#2e3440" fontSize="7.4" fontWeight="900" fontFamily="system-ui, sans-serif">HQ</text>
          </>
        );
      case 'aac':
        return (
          <>
            <circle cx="32" cy="27.5" r="2.2" fill="#2e3440" />
            <path d="M27.5 23.5 A6 6 0 0 0 27.5 31.5 M36.5 23.5 A6 6 0 0 1 36.5 31.5" fill="none" stroke="#2e3440" strokeWidth="1.7" strokeLinecap="round" />
            <path d="M24 20.5 A10 10 0 0 0 24 34.5 M40 20.5 A10 10 0 0 1 40 34.5" fill="none" stroke="#2e3440" strokeWidth="1.7" strokeLinecap="round" />
          </>
        );
      case 'ogg':
      case 'wma': {
        const c = style.accentColor;
        return (
          <>
            <circle cx="32" cy="27.5" r="8.5" fill="#ffffff" stroke="#2e3440" strokeWidth="2" />
            <polygon points="29.5,23.5 29.5,31.5 36.5,27.5" fill={c} stroke="#2e3440" strokeWidth="1.3" strokeLinejoin="round" />
          </>
        );
      }
      case 'm4a':
        return (
          <>
            <line x1="21" y1="23" x2="21" y2="27" stroke="#2e3440" strokeWidth="1.7" strokeLinecap="round" />
            <line x1="24.5" y1="20.5" x2="24.5" y2="29.5" stroke="#2e3440" strokeWidth="1.7" strokeLinecap="round" />
            <line x1="28" y1="18.5" x2="28" y2="31" stroke="#2e3440" strokeWidth="1.7" strokeLinecap="round" />
            <line x1="31.5" y1="21" x2="31.5" y2="28.5" stroke="#2e3440" strokeWidth="1.7" strokeLinecap="round" />
            <line x1="35" y1="18" x2="35" y2="31.5" stroke="#2e3440" strokeWidth="1.7" strokeLinecap="round" />
            <line x1="38.5" y1="20.5" x2="38.5" y2="29" stroke="#2e3440" strokeWidth="1.7" strokeLinecap="round" />
            <line x1="42" y1="22.5" x2="42" y2="27" stroke="#2e3440" strokeWidth="1.7" strokeLinecap="round" />
            <text x="32" y="37.8" textAnchor="middle" fill="#2e3440" fontSize="6.8" fontWeight="800" fontFamily="system-ui, sans-serif">AAC</text>
          </>
        );
      case 'opus':
        return (
          <>
            <path d="M22.5 28.5 V26.5 A9.5 9.5 0 0 1 41.5 26.5 V28.5" fill="none" stroke="#2e3440" strokeWidth="2.1" strokeLinecap="round" />
            <rect x="20" y="27" width="3.8" height="7" rx="1.6" fill="#4b5563" stroke="#2e3440" strokeWidth="1.4" />
            <rect x="40.2" y="27" width="3.8" height="7" rx="1.6" fill="#4b5563" stroke="#2e3440" strokeWidth="1.4" />
            <circle cx="32" cy="29.5" r="4.2" fill="#4b5563" stroke="#2e3440" strokeWidth="1.4" strokeDasharray="2.5 1.3" />
            <circle cx="32" cy="29.5" r="1.7" fill="#ffffff" />
          </>
        );

      // --- ARCHIVES ---
      case 'zip':
        return (
          <>
            <rect x="29.5" y="16" width="2.8" height="2.4" fill="#2e3440" />
            <rect x="32" y="19" width="2.8" height="2.4" fill="#2e3440" />
            <rect x="29.5" y="22" width="2.8" height="2.4" fill="#2e3440" />
            <rect x="32" y="25" width="2.8" height="2.4" fill="#2e3440" />
            <rect x="28.2" y="28" width="7.6" height="9.2" rx="3" fill="#9e1d36" stroke="#2e3440" strokeWidth="1.5" />
            <circle cx="32" cy="33.5" r="1.4" fill="#ffffff" />
          </>
        );
      case 'rar':
        return (
          <>
            <rect x="20.5" y="20.5" width="23" height="4.5" rx="1.5" fill="#8c223c" stroke="#2e3440" strokeWidth="1.4" />
            <rect x="20.5" y="25.5" width="23" height="4.5" rx="1.5" fill="#8c223c" stroke="#2e3440" strokeWidth="1.4" />
            <rect x="20.5" y="30.5" width="23" height="4.5" rx="1.5" fill="#8c223c" stroke="#2e3440" strokeWidth="1.4" />
            <rect x="29.8" y="19.8" width="4.4" height="16" rx="0.8" fill="#cbd5e1" stroke="#2e3440" strokeWidth="1.4" />
          </>
        );
      case '7z':
        return (
          <>
            <polygon points="22,25 32,29 32,37.5 22,33.5" fill="#b8328e" stroke="#2e3440" strokeWidth="1.5" strokeLinejoin="round" />
            <polygon points="42,25 32,29 32,37.5 42,33.5" fill="#9c2176" stroke="#2e3440" strokeWidth="1.5" strokeLinejoin="round" />
            <polygon points="19,23 29,19.5 32,24.5 22,27" fill="#d946ef" stroke="#2e3440" strokeWidth="1.3" strokeLinejoin="round" />
            <polygon points="45,23 35,19.5 32,24.5 42,27" fill="#d946ef" stroke="#2e3440" strokeWidth="1.3" strokeLinejoin="round" />
            <text x="32" y="26" textAnchor="middle" fill="#2e3440" fontSize="11.5" fontWeight="900" fontFamily="system-ui, sans-serif">7</text>
          </>
        );
      case 'tar':
        return (
          <>
            <line x1="18" y1="20.5" x2="46" y2="20.5" stroke="#2e3440" strokeWidth="1.8" strokeLinecap="round" />
            <ellipse cx="32" cy="20.5" rx="5.5" ry="2.6" fill="#ffffff" stroke="#2e3440" strokeWidth="1.5" />
            <polygon points="25,27 32,24 39,27 39,34.5 32,37.5 25,34.5" fill="#ffffff" stroke="#2e3440" strokeWidth="1.6" strokeLinejoin="round" />
            <line x1="25" y1="27" x2="32" y2="30" stroke="#2e3440" strokeWidth="1.5" />
            <line x1="39" y1="27" x2="32" y2="30" stroke="#2e3440" strokeWidth="1.5" />
            <line x1="32" y1="30" x2="32" y2="37.5" stroke="#2e3440" strokeWidth="1.5" />
          </>
        );
      case 'gzip':
        return (
          <>
            <path d="M26 25 H38 L40 34 A2 2 0 0 1 38 36 H26 A2 2 0 0 1 24 34 Z" fill="#2c5ec7" stroke="#2e3440" strokeWidth="1.6" />
            <circle cx="32" cy="21" r="4.5" fill="#ffffff" stroke="#2e3440" strokeWidth="1.7" />
            <line x1="32" y1="21" x2="34.2" y2="18.8" stroke="#2e3440" strokeWidth="1.5" strokeLinecap="round" />
          </>
        );
      case 'bzip2':
        return (
          <>
            <polygon points="29.5,26.5 37,23.5 43.5,26.5 43.5,33.5 37,36.5 29.5,33.5" fill="#ffffff" stroke="#2e3440" strokeWidth="1.5" strokeLinejoin="round" />
            <line x1="29.5" y1="26.5" x2="37" y2="29.5" stroke="#2e3440" strokeWidth="1.4" />
            <line x1="43.5" y1="26.5" x2="37" y2="29.5" stroke="#2e3440" strokeWidth="1.4" />
            <line x1="37" y1="29.5" x2="37" y2="36.5" stroke="#2e3440" strokeWidth="1.4" />
            <ellipse cx="25" cy="24" rx="4.2" ry="2.6" transform="rotate(-25 25 24)" fill="#64748b" stroke="#2e3440" strokeWidth="1.4" />
            <ellipse cx="25" cy="19.5" rx="2" ry="3" transform="rotate(-15 25 19.5)" fill="#e2e8f0" stroke="#2e3440" strokeWidth="1.2" />
          </>
        );
      case 'xz':
        return (
          <>
            <rect x="21" y="21" width="13.5" height="14.5" rx="1.8" fill="#4b6472" stroke="#2e3440" strokeWidth="1.6" />
            <text x="27.7" y="31.5" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="900" fontFamily="system-ui, sans-serif">X</text>
            <path d="M35.5 26.2 H39.5 V23.5 L44.5 28.2 L39.5 33 V30.3 H35.5 Z" fill="#2e3440" />
          </>
        );
      case 'zstd':
        return (
          <>
            <circle cx="32" cy="27.5" r="8" fill="#64748b" stroke="#2e3440" strokeWidth="2.8" strokeDasharray="3.3 1.7" />
            <circle cx="32" cy="27.5" r="6" fill="#ffffff" stroke="#2e3440" strokeWidth="1.5" />
            <polygon points="33.2,22.5 29.5,27.8 32,27.8 30.8,32.5 34.8,27 32.2,27" fill="#2e3440" />
          </>
        );

      // --- CODE & PROGRAMMING (download_d0a6c9f4.jpg) ---
      case 'html':
        return <text x="32" y="32" textAnchor="middle" fill="#e34f26" fontSize="14.5" fontWeight="900" fontFamily="ui-monospace, SFMono-Regular, monospace">{'</>'}</text>;
      case 'css':
        return <text x="32" y="35" textAnchor="middle" fill="#2665d0" fontSize="22" fontWeight="900" fontFamily="system-ui, sans-serif">#</text>;
      case 'js':
        return <text x="32" y="34.5" textAnchor="middle" fill="#1f2937" fontSize="18" fontWeight="900" fontFamily="system-ui, sans-serif">JS</text>;
      case 'ts':
        return <text x="32" y="34.5" textAnchor="middle" fill="#2d64b3" fontSize="18" fontWeight="900" fontFamily="system-ui, sans-serif">TS</text>;
      case 'py':
        return (
          <>
            {/* Stylized dual Python emblem */}
            <path d="M31.5 18.5 C27 18.5 27.2 20.5 27.2 20.5 V23 H32 V24 H25.2 C25.2 24 22.5 23.7 22.5 27.5 C22.5 31.3 25 31.2 25 31.2 H26.8 V29.2 C26.8 29.2 26.7 27 29 27 H33.5 C33.5 27 35.5 27 35.5 25 V20.8 C35.5 20.8 35.8 18.5 31.5 18.5 Z" fill="#3776ab" />
            <path d="M32.5 36.5 C37 36.5 36.8 34.5 36.8 34.5 V32 H32 V31 H38.8 C38.8 31 41.5 31.3 41.5 27.5 C41.5 23.7 39 23.8 39 23.8 H37.2 V25.8 C37.2 25.8 37.3 28 35 28 H30.5 C30.5 28 28.5 28 28.5 30 V34.2 C28.5 34.2 28.2 36.5 32.5 36.5 Z" fill="#ffd343" />
            <circle cx="29.4" cy="20.8" r="1" fill="#ffffff" />
            <circle cx="34.6" cy="34.2" r="1" fill="#ffffff" />
          </>
        );
      case 'java':
        return (
          <>
            <path d="M29.5 16.5 C28.2 18.2 31.2 19.6 29.8 21.5 M33.5 15.5 C32 17.5 35 19.2 33.4 21.2" fill="none" stroke="#d92b20" strokeWidth="1.6" strokeLinecap="round" />
            <path d="M24.5 25.5 H37.5 V30.5 A4.5 4.5 0 0 1 33 35 H29 A4.5 4.5 0 0 1 24.5 30.5 Z" fill="none" stroke="#1f2937" strokeWidth="1.7" />
            <path d="M37.5 26.8 H39.5 A2 2 0 0 1 39.5 30.8 H37.5" fill="none" stroke="#1f2937" strokeWidth="1.5" />
            <line x1="23" y1="36.8" x2="39" y2="36.8" stroke="#1f2937" strokeWidth="1.7" strokeLinecap="round" />
          </>
        );
      case 'cpp':
        return (
          <>
            <polygon points="32,17 41,22 41,32 32,37 23,32 23,22" fill="#1a5fa8" />
            <text x="29.5" y="31" textAnchor="middle" fill="#ffffff" fontSize="12" fontWeight="900" fontFamily="system-ui, sans-serif">C</text>
            <text x="37" y="29" textAnchor="middle" fill="#ffffff" fontSize="6.5" fontWeight="900" fontFamily="system-ui, sans-serif">++</text>
          </>
        );
      case 'c':
        return <text x="32" y="35" textAnchor="middle" fill="#102a5c" fontSize="22" fontWeight="900" fontFamily="system-ui, sans-serif">C</text>;
      case 'php':
        return (
          <>
            <ellipse cx="32" cy="27.5" rx="12" ry="6.5" fill="#686db3" />
            <text x="32" y="30" textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="900" fontStyle="italic" fontFamily="system-ui, sans-serif">php</text>
          </>
        );
      case 'go':
        return (
          <>
            <line x1="17.5" y1="25" x2="21.5" y2="25" stroke="#00a3c4" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="16" y1="28" x2="20.5" y2="28" stroke="#00a3c4" strokeWidth="1.6" strokeLinecap="round" />
            <text x="33.5" y="32" textAnchor="middle" fill="#00a3c4" fontSize="14.5" fontWeight="900" fontStyle="italic" fontFamily="system-ui, sans-serif">GO</text>
          </>
        );
      case 'rs':
        return (
          <>
            <circle cx="32" cy="27.5" r="8" fill="#e6580c" stroke="#e6580c" strokeWidth="2.8" strokeDasharray="3.3 1.7" />
            <circle cx="32" cy="27.5" r="6" fill="#ffffff" />
            <text x="32" y="31" textAnchor="middle" fill="#e6580c" fontSize="10.5" fontWeight="900" fontFamily="Georgia, serif">R</text>
          </>
        );
      case 'json':
        return <text x="32" y="33" textAnchor="middle" fill="#786958" fontSize="18" fontWeight="900" fontFamily="ui-monospace, SFMono-Regular, monospace">{'{ }'}</text>;
      case 'xml':
        return <text x="32" y="31.5" textAnchor="middle" fill="#00897b" fontSize="10.8" fontWeight="900" fontFamily="ui-monospace, SFMono-Regular, monospace">{'<xml>'}</text>;

      // --- INSTALLERS & PACKAGES ---
      case 'exe':
        return (
          <>
            <polygon points="22,21.5 31,20.2 31,27 22,27" fill="#0078d7" />
            <polygon points="32.5,20 42,18.6 42,27 32.5,27" fill="#0078d7" />
            <polygon points="22,28.5 31,28.5 31,35.3 22,34" fill="#0078d7" />
            <polygon points="32.5,28.5 42,28.5 42,36.8 32.5,35.5" fill="#0078d7" />
          </>
        );
      case 'msi':
      case 'aab': {
        const c = style.accentColor;
        return (
          <>
            <polygon points="21,24.5 32,28.5 32,37 21,33" fill={c} opacity="0.88" stroke="#ffffff" strokeWidth="0.9" />
            <polygon points="43,24.5 32,28.5 32,37 43,33" fill={c} stroke="#ffffff" strokeWidth="0.9" />
            <polygon points="18.5,22 29.5,18.5 32,24 21,26.5" fill={c} opacity="0.72" />
            <polygon points="45.5,22 34.5,18.5 32,24 43,26.5" fill={c} opacity="0.72" />
          </>
        );
      }
      case 'apk':
        return (
          <>
            <path d="M25 25 A7 7 0 0 1 39 25 Z" fill="#7cb342" />
            <line x1="27.5" y1="20" x2="25.8" y2="17.5" stroke="#7cb342" strokeWidth="1.4" strokeLinecap="round" />
            <line x1="36.5" y1="20" x2="38.2" y2="17.5" stroke="#7cb342" strokeWidth="1.4" strokeLinecap="round" />
            <circle cx="29.5" cy="22.5" r="0.9" fill="#ffffff" />
            <circle cx="34.5" cy="22.5" r="0.9" fill="#ffffff" />
            <rect x="25" y="26.2" width="14" height="9" rx="1.5" fill="#7cb342" />
            <rect x="21.5" y="26.5" width="2.4" height="6.5" rx="1.2" fill="#7cb342" />
            <rect x="40.1" y="26.5" width="2.4" height="6.5" rx="1.2" fill="#7cb342" />
          </>
        );
      case 'ipa':
        return (
          <>
            <path d="M32 21.8 C33.5 21.8 34.5 19.8 34.2 18.2 C32.6 18.4 31.3 19.8 31.6 21.8 Z" fill="#5ea9dd" />
            <path d="M27.5 23.2 C25 23.2 23.5 25.5 23.5 28.5 C23.5 32 25.8 36 27.8 36 C29 36 29.8 35.2 31.5 35.2 C33.2 35.2 34 36 35.2 36 C37.2 36 39.2 32.8 39.5 31.2 C37.2 30.2 36.8 27 39.2 25.8 C38.1 24 36.2 23.2 34.8 23.2 C33.2 23.2 32.2 24 31.2 24 C30.2 24 29 23.2 27.5 23.2 Z" fill="#5ea9dd" />
          </>
        );
      case 'app':
        return (
          <>
            <rect x="22" y="18" width="20" height="20" rx="4.5" fill="#007aff" />
            <path d="M32 22 L27 33 M32 22 L37 33 M28.5 30 H35.5" fill="none" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          </>
        );
      case 'deb':
        return (
          <path d="M33 28.5 C31.5 28.5 31 27 32 26 C33.5 24.8 35.5 26 35 28 C34.5 30.5 31 31.5 28.8 29.5 C26.2 27 27.5 22 31.5 20.8 C36.5 19.4 40.5 23.8 39 29.2 C37.8 33.8 32 36.5 27.5 34.5" fill="none" stroke="#b01438" strokeWidth="2.4" strokeLinecap="round" />
        );
      case 'rpm':
        return (
          <>
            <polygon points="32,18 41.5,22.8 32,27.5 22.5,22.8" fill="#ef4444" stroke="#ffffff" strokeWidth="1" strokeLinejoin="round" />
            <polygon points="22.5,22.8 32,27.5 32,37 22.5,32.2" fill="#c9241b" stroke="#ffffff" strokeWidth="1" strokeLinejoin="round" />
            <polygon points="41.5,22.8 32,27.5 32,37 41.5,32.2" fill="#991b1b" stroke="#ffffff" strokeWidth="1" strokeLinejoin="round" />
          </>
        );

      // --- DATABASES & BACKUPS ---
      case 'sql': {
        const c = style.accentColor;
        return (
          <>
            <ellipse cx="32" cy="21" rx="8.5" ry="3" fill={c} stroke="#ffffff" strokeWidth="1" />
            <path d="M23.5 21 V33.5 C23.5 35.2 27.3 36.5 32 36.5 C36.7 36.5 40.5 35.2 40.5 33.5 V21" fill={c} stroke="#ffffff" strokeWidth="1" />
            <path d="M23.5 25.5 C23.5 27.2 27.3 28.5 32 28.5 C36.7 28.5 40.5 27.2 40.5 25.5" fill="none" stroke="#ffffff" strokeWidth="1.2" />
            <path d="M23.5 29.8 C23.5 31.5 27.3 32.8 32 32.8 C36.7 32.8 40.5 31.5 40.5 29.8" fill="none" stroke="#ffffff" strokeWidth="1.2" />
          </>
        );
      }
      case 'sqlite':
        return (
          <>
            <ellipse cx="28.5" cy="21" rx="7" ry="2.6" fill="#3a9ad9" stroke="#ffffff" strokeWidth="0.9" />
            <path d="M21.5 21 V32.5 C21.5 34 24.6 35 28.5 35 C32.4 35 35.5 34 35.5 32.5 V21" fill="#3a9ad9" stroke="#ffffff" strokeWidth="0.9" />
            <path d="M21.5 25 C21.5 26.5 24.6 27.5 28.5 27.5 C32.4 27.5 35.5 26.5 35.5 25" fill="none" stroke="#ffffff" strokeWidth="1.1" />
            <path d="M21.5 29 C21.5 30.5 24.6 31.5 28.5 31.5 C32.4 31.5 35.5 30.5 35.5 29" fill="none" stroke="#ffffff" strokeWidth="1.1" />
            <path d="M33 36 C33 29 36.5 23 42.5 21 C42 26.5 39.5 32.5 34.5 35 Z" fill="#60a5fa" stroke="#ffffff" strokeWidth="1" />
          </>
        );
      case 'sqlite3':
        return (
          <>
            <ellipse cx="28.5" cy="21" rx="7" ry="2.6" fill="#116bb5" stroke="#ffffff" strokeWidth="0.9" />
            <path d="M21.5 21 V32.5 C21.5 34 24.6 35 28.5 35 C32.4 35 35.5 34 35.5 32.5 V21" fill="#116bb5" stroke="#ffffff" strokeWidth="0.9" />
            <path d="M21.5 25 C21.5 26.5 24.6 27.5 28.5 27.5 C32.4 27.5 35.5 26.5 35.5 25" fill="none" stroke="#ffffff" strokeWidth="1.1" />
            <path d="M21.5 29 C21.5 30.5 24.6 31.5 28.5 31.5 C32.4 31.5 35.5 30.5 35.5 29" fill="none" stroke="#ffffff" strokeWidth="1.1" />
            <circle cx="38" cy="32" r="5" fill="#ffffff" />
            <text x="38" y="35.5" textAnchor="middle" fill="#116bb5" fontSize="11.5" fontWeight="900" fontFamily="system-ui, sans-serif">3</text>
          </>
        );
      case 'mdb':
        return (
          <>
            <circle cx="35.5" cy="24" r="4.2" fill="#9c2136" />
            <circle cx="36.5" cy="23" r="1.4" fill="#ffffff" />
            <path d="M32.5 26.5 L23 36 L25 38 L27.5 35.5 L29 37 L31 35 L29.5 33.5 L34 29 Z" fill="#9c2136" />
          </>
        );
      case 'table_db': {
        const c = style.accentColor;
        return (
          <>
            <rect x="20" y="20" width="24" height="15.5" rx="1.8" fill="#ffffff" stroke={c} strokeWidth="2" />
            <rect x="20" y="20" width="24" height="4.2" fill={c} />
            <line x1="20" y1="28" x2="44" y2="28" stroke={c} strokeWidth="1.4" />
            <line x1="20" y1="31.8" x2="44" y2="31.8" stroke={c} strokeWidth="1.4" />
            <line x1="28" y1="24" x2="28" y2="35.5" stroke={c} strokeWidth="1.4" />
            <line x1="36" y1="24" x2="36" y2="35.5" stroke={c} strokeWidth="1.4" />
          </>
        );
      }
      case 'bak':
        return (
          <>
            <path d="M24.5 23.5 A8.5 8.5 0 1 1 24.2 31.5" fill="none" stroke="#16a34a" strokeWidth="2.3" strokeLinecap="round" />
            <polygon points="21.5,24.5 25.5,20.5 26.8,26" fill="#16a34a" />
            <path d="M32 23.5 V28 L35.2 29.8" fill="none" stroke="#16a34a" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          </>
        );

      // --- DESIGN, 3D & CAD (image_601cd139_ca95d83b.jpg) ---
      case 'psd':
        return <text x="32" y="34" textAnchor="middle" fill="#1e73e8" fontSize="18" fontWeight="900" fontFamily="system-ui, sans-serif">Ps</text>;
      case 'ai':
        return (
          <>
            <rect x="22" y="18.5" width="20" height="19" rx="2.5" fill="none" stroke="#d95f02" strokeWidth="2" />
            <text x="32" y="32" textAnchor="middle" fill="#d95f02" fontSize="13.5" fontWeight="900" fontFamily="system-ui, sans-serif">Ai</text>
          </>
        );
      case 'sketch':
        return (
          <>
            <polygon points="24,22 40,22 43.5,26.5 32,37 20.5,26.5" fill="#fbbf24" />
            <polygon points="24,22 40,22 36.5,26.5 27.5,26.5" fill="#fde047" />
            <polygon points="27.5,26.5 36.5,26.5 32,37" fill="#f59e0b" />
          </>
        );
      case 'fig':
        return (
          <>
            <rect x="26" y="17.5" width="6" height="6" rx="3" fill="#f24e1e" />
            <rect x="32" y="17.5" width="6" height="6" rx="3" fill="#ff7262" />
            <rect x="26" y="23.5" width="6" height="6" rx="3" fill="#a259ff" />
            <circle cx="35" cy="26.5" r="3" fill="#1abcfe" />
            <path d="M26 32.5 A3 3 0 0 1 29 29.5 H32 V32.5 A3 3 0 0 1 26 32.5 Z" fill="#0acf83" />
          </>
        );
      case 'blend':
        return (
          <>
            <polygon points="32,20.5 38.5,24 32,27.5 25.5,24" fill="#fb923c" stroke="#d96b16" strokeWidth="1" />
            <polygon points="25.5,24 32,27.5 32,34.5 25.5,31" fill="#ea580c" />
            <polygon points="38.5,24 32,27.5 32,34.5 38.5,31" fill="#c2410c" />
            <line x1="32" y1="20.5" x2="32" y2="16.5" stroke="#d96b16" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="25.5" y1="31" x2="21.5" y2="33.5" stroke="#d96b16" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="38.5" y1="31" x2="42.5" y2="33.5" stroke="#d96b16" strokeWidth="1.6" strokeLinecap="round" />
          </>
        );
      case 'obj':
        return (
          <>
            <polygon points="32,18 41,23 41,33 32,38 23,33 23,23" fill="none" stroke="#0e857c" strokeWidth="1.8" />
            <line x1="32" y1="18" x2="32" y2="38" stroke="#0e857c" strokeWidth="1.2" strokeDasharray="2 1.5" />
            <line x1="23" y1="23" x2="32" y2="28" stroke="#0e857c" strokeWidth="1.4" />
            <line x1="41" y1="23" x2="32" y2="28" stroke="#0e857c" strokeWidth="1.4" />
            <line x1="23" y1="33" x2="41" y2="23" stroke="#0e857c" strokeWidth="1.1" strokeDasharray="2 1.5" />
          </>
        );
      case 'fbx':
        return (
          <>
            <polygon points="32,18 41,23 41,33 32,38 23,33 23,23" fill="none" stroke="#0097a7" strokeWidth="1.7" />
            <line x1="32" y1="18" x2="32" y2="28" stroke="#0097a7" strokeWidth="1.5" />
            <line x1="23" y1="33" x2="32" y2="28" stroke="#0097a7" strokeWidth="1.5" />
            <line x1="41" y1="33" x2="32" y2="28" stroke="#0097a7" strokeWidth="1.5" />
            <circle cx="32" cy="18" r="1.7" fill="#0097a7" />
            <circle cx="41" cy="23" r="1.7" fill="#0097a7" />
            <circle cx="41" cy="33" r="1.7" fill="#0097a7" />
            <circle cx="32" cy="38" r="1.7" fill="#0097a7" />
            <circle cx="23" cy="33" r="1.7" fill="#0097a7" />
            <circle cx="23" cy="23" r="1.7" fill="#0097a7" />
          </>
        );
      case 'stl':
        return (
          <>
            <rect x="29" y="16" width="6" height="4" fill="#37419e" />
            <polygon points="30,20 34,20 32,23.5" fill="#37419e" />
            <polygon points="32,25.5 39,31 32,36 25,31" fill="none" stroke="#37419e" strokeWidth="1.6" />
            <line x1="25" y1="31" x2="39" y2="31" stroke="#37419e" strokeWidth="1.2" />
            <line x1="32" y1="25.5" x2="32" y2="36" stroke="#37419e" strokeWidth="1.2" />
          </>
        );
      case 'step':
        return (
          <>
            <rect x="20.5" y="18" width="23" height="18" rx="1.8" fill="#ffffff" stroke="#4e6d8a" strokeWidth="1.8" />
            <circle cx="28.5" cy="24.5" r="3.4" fill="none" stroke="#4e6d8a" strokeWidth="2" strokeDasharray="2 1.2" />
            <circle cx="35.5" cy="29.5" r="3.4" fill="none" stroke="#4e6d8a" strokeWidth="2" strokeDasharray="2 1.2" />
          </>
        );
      case 'stp':
      case 'conf': {
        const c = style.accentColor;
        return (
          <>
            <circle cx="32" cy="27.5" r="6.8" fill="none" stroke={c} strokeWidth="4.2" strokeDasharray="3.1 1.6" />
            <circle cx="32" cy="27.5" r="4.6" fill={c} />
            <circle cx="32" cy="27.5" r="2.1" fill="#ffffff" />
          </>
        );
      }
      case 'dwg':
        return (
          <>
            <path d="M27.5 18 L22.5 36 M27.5 18 L32.5 36" fill="none" stroke="#c62828" strokeWidth="1.9" strokeLinecap="round" />
            <circle cx="27.5" cy="18" r="1.8" fill="#c62828" />
            <rect x="33" y="21" width="9.5" height="13" fill="none" stroke="#c62828" strokeWidth="1.5" />
            <line x1="33" y1="27" x2="42.5" y2="27" stroke="#c62828" strokeWidth="1.3" />
          </>
        );
      case 'dxf':
        return (
          <>
            <path d="M22 18.5 V35.5 H42" fill="none" stroke="#7b1212" strokeWidth="1.8" strokeLinecap="round" />
            <polyline points="24,23 29.5,27 34,23.5 39,29.5" fill="none" stroke="#7b1212" strokeWidth="1.5" />
            <circle cx="24" cy="23" r="1.7" fill="#7b1212" />
            <circle cx="29.5" cy="27" r="1.7" fill="#7b1212" />
            <circle cx="34" cy="23.5" r="1.7" fill="#7b1212" />
            <circle cx="39" cy="29.5" r="1.7" fill="#7b1212" />
          </>
        );

      // --- E-BOOKS ---
      case 'epub':
        return (
          <>
            <rect x="24" y="20" width="16" height="16" rx="2.5" transform="rotate(45 32 28)" fill="none" stroke="#78b824" strokeWidth="3.2" />
            <rect x="29" y="25" width="6" height="6" rx="1" transform="rotate(45 32 28)" fill="#78b824" />
          </>
        );
      case 'mobi':
        return (
          <>
            <rect x="22" y="18.5" width="20" height="19" rx="2.5" fill="#009944" />
            <rect x="25.5" y="22.5" width="9" height="1.8" rx="0.9" fill="#ffffff" />
            <rect x="25.5" y="26.5" width="13" height="1.8" rx="0.9" fill="#ffffff" />
            <rect x="25.5" y="30.5" width="10" height="1.8" rx="0.9" fill="#ffffff" />
          </>
        );
      case 'azw':
        return (
          <>
            <rect x="21" y="18.5" width="16" height="19" rx="2" fill="#e68a14" />
            <path d="M31.5 25.5 H37.5 V22.8 L43.5 28 L37.5 33.2 V30.5 H31.5 Z" fill="#ffffff" stroke="#e68a14" strokeWidth="1.3" strokeLinejoin="round" />
          </>
        );
      case 'azw3':
        return (
          <>
            <rect x="22" y="18.5" width="20" height="19" rx="2" fill="#ffffff" stroke="#c45908" strokeWidth="1.8" />
            <line x1="25.5" y1="23" x2="38.5" y2="23" stroke="#c45908" strokeWidth="1.6" />
            <line x1="25.5" y1="26.5" x2="38.5" y2="26.5" stroke="#c45908" strokeWidth="1.6" />
            <line x1="25.5" y1="30" x2="38.5" y2="30" stroke="#c45908" strokeWidth="1.6" />
            <line x1="25.5" y1="33.5" x2="34" y2="33.5" stroke="#c45908" strokeWidth="1.6" />
          </>
        );
      case 'fb2':
        return (
          <>
            <rect x="22.5" y="18" width="19" height="20" rx="2" fill="#007f73" />
            <polygon points="26,18 30.5,18 30.5,26.5 28.25,24.5 26,26.5" fill="#ffffff" />
          </>
        );
      case 'djvu':
        return (
          <>
            <rect x="22.5" y="18.5" width="19" height="19" rx="1.6" fill="#ffffff" stroke="#7c8f32" strokeWidth="1.8" />
            <rect x="25" y="21" width="6.5" height="6.5" fill="#7c8f32" />
            <line x1="33.5" y1="22" x2="39" y2="22" stroke="#7c8f32" strokeWidth="1.5" />
            <line x1="33.5" y1="25.5" x2="39" y2="25.5" stroke="#7c8f32" strokeWidth="1.5" />
            <line x1="25" y1="30.5" x2="39" y2="30.5" stroke="#7c8f32" strokeWidth="1.5" />
            <line x1="25" y1="34" x2="36" y2="34" stroke="#7c8f32" strokeWidth="1.5" />
          </>
        );

      // --- FONTS ---
      case 'ttf':
        return <text x="32" y="34" textAnchor="middle" fill="#7e22ce" fontSize="18" fontWeight="700" fontFamily="Georgia, 'Times New Roman', serif">TT</text>;
      case 'otf':
        return <text x="32" y="34.5" textAnchor="middle" fill="#8e24aa" fontSize="22" fontWeight="700" fontStyle="italic" fontFamily="Georgia, 'Times New Roman', serif">O</text>;
      case 'woff':
        return (
          <>
            <circle cx="28" cy="25.5" r="7" fill="none" stroke="#c2185b" strokeWidth="1.5" />
            <ellipse cx="28" cy="25.5" rx="3.2" ry="7" fill="none" stroke="#c2185b" strokeWidth="1.3" />
            <line x1="21" y1="25.5" x2="35" y2="25.5" stroke="#c2185b" strokeWidth="1.3" />
            <rect x="30" y="27.5" width="14" height="9.5" rx="1.8" fill="#c2185b" />
            <text x="37" y="35" textAnchor="middle" fill="#ffffff" fontSize="7.8" fontWeight="800" fontFamily="system-ui, sans-serif">Aa</text>
          </>
        );
      case 'woff2':
        return <text x="32" y="34" textAnchor="middle" fill="#ad1457" fontSize="18" fontWeight="800" fontFamily="system-ui, sans-serif">Aa</text>;
      case 'eot':
        return (
          <>
            <rect x="23" y="18.5" width="18" height="18" rx="2.5" fill="#7c3aed" opacity="0.35" stroke="#4527a0" strokeWidth="1.8" />
            <text x="32" y="32.5" textAnchor="middle" fill="#4527a0" fontSize="14.5" fontWeight="900" fontFamily="Georgia, serif">F</text>
          </>
        );

      // --- DISK & VM IMAGES ---
      case 'iso':
        return (
          <>
            <circle cx="32" cy="27.5" r="9.5" fill="#94a3b8" stroke="#5f788c" strokeWidth="1.6" />
            <circle cx="32" cy="27.5" r="3" fill="#ffffff" stroke="#5f788c" strokeWidth="1.2" />
            <path d="M26 21 L30 25.5 M34 29.5 L38 34" stroke="#ffffff" strokeWidth="1.4" opacity="0.7" />
          </>
        );
      case 'img_disk':
        return (
          <>
            <rect x="22.5" y="17.5" width="19" height="20" rx="2" fill="#2478d6" />
            <circle cx="32" cy="25.5" r="5.5" fill="#ffffff" />
            <circle cx="32" cy="25.5" r="1.8" fill="#2478d6" />
            <line x1="25" y1="34" x2="32" y2="28" stroke="#2478d6" strokeWidth="1.8" strokeLinecap="round" />
          </>
        );
      case 'dmg':
        return (
          <>
            <rect x="22.5" y="18" width="19" height="19" rx="2.2" fill="#2a8ce0" />
            <circle cx="32" cy="26" r="3.6" fill="#ffffff" />
            <rect x="24.5" y="32.8" width="15" height="2.2" rx="1" fill="#ffffff" />
          </>
        );
      case 'vhd':
        return (
          <>
            <polygon points="24,20 40,20 43.5,31 20.5,31" fill="#003366" />
            <rect x="20.5" y="31" width="23" height="5" rx="1.2" fill="#003366" stroke="#ffffff" strokeWidth="0.9" />
            <circle cx="24" cy="33.5" r="1" fill="#ffffff" />
            <circle cx="27" cy="33.5" r="1" fill="#ffffff" />
          </>
        );
      case 'vhdx':
        return (
          <>
            <polygon points="24.5,20 39.5,20 43,30.5 21,30.5" fill="#1546a8" />
            <ellipse cx="32" cy="24.8" rx="5.5" ry="2.6" fill="#ffffff" />
            <circle cx="32" cy="24.8" r="1.3" fill="#1546a8" />
            <rect x="21" y="30.5" width="22" height="5" rx="1.2" fill="#1546a8" stroke="#ffffff" strokeWidth="0.9" />
          </>
        );
      case 'vmdk':
        return (
          <>
            <polygon points="24,19 40,19 43,31 21,31" fill="#0284c7" />
            <circle cx="32" cy="24.5" r="4.5" fill="#ffffff" />
            <circle cx="32" cy="24.5" r="1.4" fill="#0284c7" />
            <rect x="21" y="31.5" width="22" height="4.5" rx="1.2" fill="#0284c7" />
          </>
        );

      // --- CONFIG, LOGS, SECURITY & TORRENT ---
      case 'log':
        return (
          <>
            <rect x="20.5" y="19" width="23" height="16.5" rx="2.2" fill="#526471" />
            <text x="27" y="29" textAnchor="middle" fill="#ffffff" fontSize="9.5" fontWeight="900" fontFamily="ui-monospace, monospace">{'>_'}</text>
          </>
        );
      case 'ini':
        return (
          <>
            <circle cx="26" cy="29" r="4.8" fill="none" stroke="#4b5563" strokeWidth="3.2" strokeDasharray="2.3 1.2" />
            <circle cx="26" cy="29" r="1.8" fill="#ffffff" />
            <line x1="35" y1="19" x2="35" y2="35" stroke="#4b5563" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="35" cy="25" r="2" fill="#4b5563" />
            <line x1="40.5" y1="19" x2="40.5" y2="35" stroke="#4b5563" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="40.5" cy="30.5" r="2" fill="#4b5563" />
          </>
        );
      case 'cfg':
        return (
          <>
            <circle cx="27" cy="26.5" r="5" fill="none" stroke="#496d89" strokeWidth="3.2" strokeDasharray="2.4 1.2" />
            <circle cx="27" cy="26.5" r="1.8" fill="#ffffff" />
            <path d="M31.5 34.5 L40 25.5" stroke="#496d89" strokeWidth="3.2" strokeLinecap="round" />
            <circle cx="40.5" cy="25" r="2.6" fill="#496d89" />
            <circle cx="41.2" cy="24.3" r="1.2" fill="#ffffff" />
          </>
        );
      case 'yaml':
      case 'yml': {
        const c = style.accentColor;
        return (
          <>
            <rect x="20" y="19" width="7" height="3.5" rx="0.8" fill={c} />
            <path d="M23.5 22.5 V32.5 H28.5 M23.5 27 H28.5" fill="none" stroke={c} strokeWidth="1.5" />
            <rect x="28.5" y="25.2" width="11" height="3.5" rx="0.8" fill={c} />
            <rect x="28.5" y="30.8" width="13.5" height="3.5" rx="0.8" fill={c} />
          </>
        );
      }
      case 'toml':
        return <text x="32" y="33" textAnchor="middle" fill="#b45a14" fontSize="18" fontWeight="900" fontFamily="ui-monospace, monospace">{'[ ]'}</text>;
      case 'env':
        return (
          <>
            <text x="22" y="32" textAnchor="middle" fill="#006e2e" fontSize="16" fontWeight="900" fontFamily="ui-monospace, monospace">{'{'}</text>
            <text x="42" y="32" textAnchor="middle" fill="#006e2e" fontSize="16" fontWeight="900" fontFamily="ui-monospace, monospace">{'}'}</text>
            <circle cx="32" cy="24" r="3.2" fill="#006e2e" />
            <circle cx="32" cy="24" r="1.2" fill="#ffffff" />
            <rect x="30.8" y="26.8" width="2.4" height="7" fill="#006e2e" />
          </>
        );
      case 'pem':
        return (
          <>
            <circle cx="26.5" cy="27.5" r="4.5" fill="#bfa123" />
            <circle cx="25.8" cy="27.5" r="1.4" fill="#ffffff" />
            <path d="M31 26.2 H42 V29 H39.5 V31 H37 V29 H31 Z" fill="#bfa123" />
          </>
        );
      case 'crt':
      case 'cer': {
        const c = style.accentColor;
        return (
          <>
            <rect x="21" y="20" width="22" height="15" rx="2" fill="#ffffff" stroke={c} strokeWidth="1.8" />
            <line x1="24" y1="24" x2="34" y2="24" stroke={c} strokeWidth="1.5" />
            <line x1="24" y1="27.5" x2="32" y2="27.5" stroke={c} strokeWidth="1.5" />
            <line x1="24" y1="31" x2="30" y2="31" stroke={c} strokeWidth="1.5" />
            <circle cx="37.5" cy="30.5" r="4.5" fill={c} />
            <polyline points="35.5,30.5 37,32 39.8,29" fill="none" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </>
        );
      }
      case 'torrent':
        return (
          <>
            <path d="M26 33 V24.5 A6 6 0 0 1 38 24.5 V30.5" fill="none" stroke="#2e9e3e" strokeWidth="4" strokeLinecap="round" />
            <polygon points="33.5,29.5 42.5,29.5 38,35.5" fill="#2e9e3e" />
          </>
        );

      default:
        return (
          <>
            <rect x="18" y="19" width="28" height="2.6" rx="1.3" fill="#64748b" />
            <rect x="18" y="24.5" width="28" height="2.6" rx="1.3" fill="#64748b" />
            <rect x="18" y="30" width="20" height="2.6" rx="1.3" fill="#64748b" />
          </>
        );
    }
  };

  const isRibbon = style.variant === 'ribbon';
  const foldFill = style.variant === 'coloredFold' ? style.bannerColor : '#ffffff';
  const sheetBg = style.sheetFill || '#ffffff';
  const labelTextColor = style.bannerTextColor || '#ffffff';

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none transition-transform group-hover:scale-105 ${sizeClasses} ${className}`}
      title={info.label}
    >
      <svg
        viewBox="0 0 64 64"
        className="w-full h-full drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
        aria-hidden="true"
      >
        {/* Document sheet body */}
        <path
          d="M16.5 4.5 H39.5 L53 18 V54 A5.5 5.5 0 0 1 47.5 59.5 H16.5 A5.5 5.5 0 0 1 11 54 V10 A5.5 5.5 0 0 1 16.5 4.5 Z"
          fill={sheetBg}
        />

        {/* Inside-sheet colored bottom banner */}
        {!isRibbon && (
          <path
            d="M11 42.5 H53 V54 A5.5 5.5 0 0 1 47.5 59.5 H16.5 A5.5 5.5 0 0 1 11 54 Z"
            fill={style.bannerColor}
          />
        )}

        {/* Format-specific center icon emblem */}
        {renderInnerGraphic()}

        {/* Outer sheet border */}
        <path
          d="M16.5 4.5 H39.5 L53 18 V54 A5.5 5.5 0 0 1 47.5 59.5 H16.5 A5.5 5.5 0 0 1 11 54 V10 A5.5 5.5 0 0 1 16.5 4.5 Z"
          fill="none"
          stroke={style.borderColor}
          strokeWidth="3"
          strokeLinejoin="round"
        />

        {/* Top-right folded corner */}
        <path
          d="M39.5 4.5 L53 18 H42.5 A3 3 0 0 1 39.5 15 Z"
          fill={foldFill}
          stroke={style.borderColor}
          strokeWidth="3"
          strokeLinejoin="round"
        />

        {/* Wide protruding ribbon banner for Video formats */}
        {isRibbon && (
          <rect
            x="6.5"
            y="41.5"
            width="51"
            height="14.5"
            rx="3.2"
            fill={style.bannerColor}
          />
        )}

        {/* Bold UPPERCASE format label inside banner */}
        <text
          x="32"
          y={isRibbon ? 52.3 : 54.6}
          textAnchor="middle"
          fill={labelTextColor}
          fontSize={bannerFontSize}
          fontWeight="800"
          fontFamily="system-ui, -apple-system, sans-serif"
          letterSpacing="0.25"
        >
          {style.bannerLabel}
        </text>
      </svg>
    </div>
  );
};

export const FileDocIcon = React.memo(FileDocIconComponent);
