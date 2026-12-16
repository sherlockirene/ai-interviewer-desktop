// 图表滚动测试复用普通 Storybook 的正式主题与应用桥接。
import { setProjectAnnotations } from '@storybook/react-vite';
import * as annotations from '../../.storybook/preview';

setProjectAnnotations([annotations]);
