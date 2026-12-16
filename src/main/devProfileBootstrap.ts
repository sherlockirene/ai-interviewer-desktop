// 中文：开发档案须先于单实例锁和任何用户数据访问初始化。
import { mkdirSync } from 'node:fs';
import { app } from 'electron';
import { initializeDevProfile } from './devProfile';

initializeDevProfile(app, process.env, mkdirSync);
