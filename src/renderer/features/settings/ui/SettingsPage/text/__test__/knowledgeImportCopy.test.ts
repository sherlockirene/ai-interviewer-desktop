import { expect, it } from 'vitest';
import { commonSectionText } from '../commonSectionText';

it('导入说明引导用户添加文件，不再要求选择知识库目标', () => {
  expect(commonSectionText.knowledgeBase.importHelper).toBe('Files are parsed automatically before indexing.');
  expect(commonSectionText.knowledgeBase.documentImport.preview.confirm).toBe('Index ready files');
});
