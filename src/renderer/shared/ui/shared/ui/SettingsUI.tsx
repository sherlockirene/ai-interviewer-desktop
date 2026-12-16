import { ChevronLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface SettingsUIProps {
  getBackFun?: () => void;
  className?: string;
}

const SettingsUI = ({ getBackFun, ...props }: SettingsUIProps) => {
  const { t } = useTranslation('common');

  return (
    <div className="p-6">
      <div className="flex flex-row  p-2">
        <ChevronLeft
          className="hover:bg-opacity-60 rounded-full"
          onClick={getBackFun}
        />
        <h1 className="text-2xl font-bold mb-4">{t('settingsUI.title')}</h1>
      </div>
      <div className="space-y-4">
        <label className="flex items-center">
          <input type="checkbox" className="mr-2" />
          <span>{t('settingsUI.darkMode')}</span>
        </label>

        <label className="flex items-center">
          <input type="checkbox" className="mr-2" />
          <span>{t('settingsUI.minimizeToTray')}</span>
        </label>
      </div>
    </div>
  );
};

export default SettingsUI;
