#!/usr/bin/env node
/**
 * AI Prompt Assembly Refactor Task Runner
 * Usage: node refactor-task.js [command] [args]
 * 
 * Commands:
 *   list                     - 显示所有任务
 *   current                  - 显示当前任务
 *   next                     - 显示下一个待执行任务
 *   start <step-id>          - 开始执行指定任务
 *   complete <step-id>       - 标记任务完成
 *   verify <step-id>         - 验证任务是否通过测试
 *   progress                 - 显示整体进度
 *   prompt [step-id]         - 输出组装好的完整prompt（用于/loop）
 *   reset [step-id]          - 重置任务状态为pending（用于手动回退）
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const TASKS_FILE = path.join(__dirname, 'refactor-tasks.json');

// ANSI颜色代码
const COLORS = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function loadTasks() {
  const content = fs.readFileSync(TASKS_FILE, 'utf-8');
  return JSON.parse(content);
}

function saveTasks(tasks) {
  fs.writeFileSync(TASKS_FILE, JSON.stringify(tasks, null, 2) + '\n');
}

function colorize(text, color) {
  return `${COLORS[color]}${text}${COLORS.reset}`;
}

function getStatusIcon(status) {
  switch (status) {
    case 'completed': return colorize('✓', 'green');
    case 'in_progress': return colorize('▶', 'yellow');
    case 'pending': return colorize('○', 'dim');
    case 'failed': return colorize('✗', 'red');
    default: return colorize('?', 'dim');
  }
}

function formatStep(step, indent = '') {
  const icon = getStatusIcon(step.status);
  const name = step.status === 'in_progress' 
    ? colorize(step.name, 'bright')
    : step.name;
  const id = colorize(`[${step.id}]`, 'dim');
  
  let output = `${indent}${icon} ${id} ${name}\n`;
  
  if (step.status === 'in_progress' || step.status === 'pending') {
    output += `${indent}   ${COLORS.dim}测试: ${step.testFile}${COLORS.reset}\n`;
    output += `${indent}   ${COLORS.dim}实现: ${step.implFile || 'N/A'}${COLORS.reset}\n`;
    if (step.blockedBy && step.blockedBy.length > 0) {
      output += `${indent}   ${COLORS.dim}依赖: ${step.blockedBy.join(', ')}${COLORS.reset}\n`;
    }
  }
  
  return output;
}

function listCommand() {
  const tasks = loadTasks();
  
  console.log('\n' + colorize('═'.repeat(70), 'cyan'));
  console.log(colorize(`  ${tasks.description}`, 'bright'));
  console.log(colorize('═'.repeat(70), 'cyan') + '\n');
  
  for (const phase of tasks.phases) {
    const phaseIcon = getStatusIcon(phase.status);
    const phaseName = colorize(phase.name, 'bright');
    const phaseId = colorize(`[${phase.id}]`, 'dim');
    console.log(`${phaseIcon} ${phaseId} ${phaseName}`);
    console.log(colorize(`   ${phase.description}`, 'dim'));
    console.log();
    
    for (const step of phase.steps) {
      console.log(formatStep(step, '   '));
    }
    console.log();
  }
  
  console.log(colorize('─'.repeat(70), 'dim'));
  console.log(colorize('使用说明:', 'bright'));
  console.log('  node refactor-task.js start <step-id>    - 开始任务');
  console.log('  node refactor-task.js complete <step-id> - 完成任务');
  console.log('  node refactor-task.js verify <step-id>   - 运行测试验证');
  console.log('  node refactor-task.js progress           - 查看进度');
}

function currentCommand() {
  const tasks = loadTasks();
  
  // 查找in_progress的任务
  for (const phase of tasks.phases) {
    const currentStep = phase.steps.find(s => s.status === 'in_progress');
    if (currentStep) {
      console.log('\n' + colorize('当前执行任务:', 'bright'));
      console.log(formatStep(currentStep));
      console.log(colorize('验证清单:', 'bright'));
      for (const v of currentStep.validation) {
        console.log(`  • ${v}`);
      }
      return;
    }
  }
  
  // 查找第一个pending任务
  for (const phase of tasks.phases) {
    const nextStep = phase.steps.find(s => s.status === 'pending');
    if (nextStep) {
      console.log('\n' + colorize('当前无执行任务，下一个可用任务:', 'yellow'));
      console.log(formatStep(nextStep));
      
      if (nextStep.blockedBy && nextStep.blockedBy.length > 0) {
        console.log(colorize('\n依赖任务:', 'yellow'));
        for (const dep of nextStep.blockedBy) {
          console.log(`  • ${dep}`);
        }
      }
      return;
    }
  }
  
  console.log(colorize('\n🎉 所有任务已完成！', 'green'));
}

function nextCommand() {
  const tasks = loadTasks();
  
  for (const phase of tasks.phases) {
    // 跳过已完成的phase
    if (phase.status === 'completed') continue;
    
    // 找到第一个可执行的step（pending且依赖已完成）
    for (const step of phase.steps) {
      if (step.status !== 'pending') continue;
      
      const blocked = step.blockedBy?.some(depId => {
        for (const p of tasks.phases) {
          const depStep = p.steps.find(s => s.id === depId);
          if (depStep && depStep.status !== 'completed') return true;
        }
        return false;
      });
      
      if (!blocked) {
        console.log('\n' + colorize('下一个待执行任务:', 'bright'));
        console.log(formatStep(step));
        console.log(colorize('预计用时:', 'dim'), step.estimatedTime);
        console.log(colorize('验证要点:', 'bright'));
        for (const v of step.validation) {
          console.log(`  • ${v}`);
        }
        return;
      }
    }
  }
  
  console.log(colorize('\n没有待执行的任务', 'dim'));
}

function startCommand(stepId) {
  if (!stepId) {
    console.error(colorize('错误: 请提供step-id', 'red'));
    console.log('用法: node refactor-task.js start <step-id>');
    return;
  }
  
  const tasks = loadTasks();
  let found = false;
  
  for (const phase of tasks.phases) {
    for (const step of phase.steps) {
      if (step.id === stepId) {
        found = true;
        
        // 检查依赖
        const blocked = step.blockedBy?.some(depId => {
          for (const p of tasks.phases) {
            const depStep = p.steps.find(s => s.id === depId);
            if (depStep && depStep.status !== 'completed') {
              console.error(colorize(`错误: 依赖任务 ${depId} 未完成`, 'red'));
              return true;
            }
          }
          return false;
        });
        
        if (blocked) return;
        
        // 更新状态
        step.status = 'in_progress';
        phase.status = 'in_progress';
        tasks.currentStep = stepId;
        tasks.currentPhase = step.phase;
        
        saveTasks(tasks);
        console.log(colorize(`\n▶ 已开始任务: ${step.name}`, 'green'));
        console.log(colorize('验证清单:', 'bright'));
        for (const v of step.validation) {
          console.log(`  • ${v}`);
        }
        return;
      }
    }
  }
  
  if (!found) {
    console.error(colorize(`错误: 未找到任务 ${stepId}`, 'red'));
  }
}

function completeCommand(stepId) {
  if (!stepId) {
    console.error(colorize('错误: 请提供step-id', 'red'));
    return;
  }
  
  const tasks = loadTasks();
  let found = false;
  
  for (const phase of tasks.phases) {
    for (const step of phase.steps) {
      if (step.id === stepId) {
        found = true;
        step.status = 'completed';
        step.completedAt = new Date().toISOString();
        
        // 检查phase是否完成
        const allCompleted = phase.steps.every(s => s.status === 'completed');
        if (allCompleted) {
          phase.status = 'completed';
          phase.completedAt = new Date().toISOString();
        }
        
        // 清除current
        if (tasks.currentStep === stepId) {
          tasks.currentStep = null;
          tasks.currentPhase = null;
        }
        
        saveTasks(tasks);
        console.log(colorize(`\n✓ 已完成任务: ${step.name}`, 'green'));
        
        if (allCompleted) {
          console.log(colorize(`✓ Phase完成: ${phase.name}`, 'green'));
        }
        return;
      }
    }
  }
  
  if (!found) {
    console.error(colorize(`错误: 未找到任务 ${stepId}`, 'red'));
  }
}

function verifyCommand(stepId) {
  if (!stepId) {
    console.error(colorize('错误: 请提供step-id', 'red'));
    return;
  }
  
  const tasks = loadTasks();
  let step = null;
  
  for (const phase of tasks.phases) {
    step = phase.steps.find(s => s.id === stepId);
    if (step) break;
  }
  
  if (!step) {
    console.error(colorize(`错误: 未找到任务 ${stepId}`, 'red'));
    return;
  }
  
  if (!step.testCommand) {
    console.log(colorize('该任务没有自动化测试命令', 'yellow'));
    return;
  }
  
  console.log(colorize(`\n运行测试: ${step.testCommand}`, 'cyan'));
  console.log(colorize('─'.repeat(70), 'dim'));
  
  try {
    execSync(step.testCommand, { 
      stdio: 'inherit',
      cwd: path.join(__dirname, '..')
    });
    console.log(colorize('\n✓ 测试通过', 'green'));
  } catch (error) {
    console.log(colorize('\n✗ 测试失败', 'red'));
    process.exit(1);
  }
}

function progressCommand() {
  const tasks = loadTasks();
  
  let totalSteps = 0;
  let completedSteps = 0;
  let inProgressSteps = 0;
  
  for (const phase of tasks.phases) {
    for (const step of phase.steps) {
      totalSteps++;
      if (step.status === 'completed') completedSteps++;
      if (step.status === 'in_progress') inProgressSteps++;
    }
  }
  
  const percentage = Math.round((completedSteps / totalSteps) * 100);
  
  console.log('\n' + colorize('═'.repeat(70), 'cyan'));
  console.log(colorize('  整体进度', 'bright'));
  console.log(colorize('═'.repeat(70), 'cyan'));
  console.log();
  
  // 进度条
  const barWidth = 50;
  const filled = Math.round((percentage / 100) * barWidth);
  const bar = '█'.repeat(filled) + '░'.repeat(barWidth - filled);
  console.log(`  [${colorize(bar, 'green')}] ${percentage}%`);
  console.log();
  
  console.log(`  总任务: ${totalSteps}`);
  console.log(`  ${colorize('已完成:', 'green')} ${completedSteps}`);
  console.log(`  ${colorize('进行中:', 'yellow')} ${inProgressSteps}`);
  console.log(`  ${colorize('待开始:', 'dim')} ${totalSteps - completedSteps - inProgressSteps}`);
  
  console.log('\n' + colorize('Phase进度:', 'bright'));
  for (const phase of tasks.phases) {
    const phaseTotal = phase.steps.length;
    const phaseCompleted = phase.steps.filter(s => s.status === 'completed').length;
    const phasePercent = Math.round((phaseCompleted / phaseTotal) * 100);
    const icon = phase.status === 'completed' ? '✓' : 
                 phase.status === 'in_progress' ? '▶' : '○';
    console.log(`  ${icon} ${phase.name}: ${phaseCompleted}/${phaseTotal} (${phasePercent}%)`);
  }
  
  console.log();
}

function validateCommand(stepId) {
  if (!stepId) {
    console.error(colorize('错误: 请提供step-id', 'red'));
    return;
  }

  const tasks = loadTasks();
  let step = null;

  for (const phase of tasks.phases) {
    step = phase.steps.find(s => s.id === stepId);
    if (step) break;
  }

  if (!step) {
    console.error(colorize(`错误: 未找到任务 ${stepId}`, 'red'));
    return;
  }

  console.log('\n' + colorize(`验证任务: ${step.name}`, 'bright'));
  console.log(colorize('─'.repeat(70), 'dim'));

  let allPassed = true;
  for (let i = 0; i < step.validation.length; i++) {
    const v = step.validation[i];
    process.stdout.write(`  ${i + 1}. ${v} ... `);

    // 这里可以添加实际的验证逻辑
    // 目前只是模拟验证过程
    console.log(colorize('待人工确认', 'yellow'));
  }

  console.log('\n' + colorize('验证方式:', 'bright'));
  console.log('  1. 运行测试: node refactor-task.js verify ' + stepId);
  console.log('  2. 代码审查: 检查' + (step.implFile || '实现文件'));
  console.log('  3. 功能测试: 在应用中验证功能正常');
}

function promptCommand(stepId) {
  const tasks = loadTasks();

  if (!stepId) {
    // 如果没有提供stepId，使用currentStep
    stepId = tasks.currentStep;

    // 如果没有currentStep，提示用户先运行start
    if (!stepId) {
      // 找到下一个可执行的任务（用于提示）
      let nextStep = null;
      for (const phase of tasks.phases) {
        if (phase.status === 'completed') continue;
        for (const step of phase.steps) {
          if (step.status !== 'pending') continue;
          const blocked = step.blockedBy?.some(depId => {
            for (const p of tasks.phases) {
              const depStep = p.steps.find(s => s.id === depId);
              if (depStep && depStep.status !== 'completed') return true;
            }
            return false;
          });
          if (!blocked) {
            nextStep = step;
            break;
          }
        }
        if (nextStep) break;
      }

      if (nextStep) {
        console.error(colorize('\nℹ️  没有正在进行的任务', 'yellow'));
        console.log('下一个可执行任务：');
        console.log(`  ID: ${nextStep.id}`);
        console.log(`  名称: ${nextStep.name}`);
        console.log('\n请先运行 start 命令开始任务：');
        console.log(`  node .claude/refactor-task.js start ${nextStep.id}`);
        console.log('\n或直接指定step-id获取prompt：');
        console.log(`  node .claude/refactor-task.js prompt ${nextStep.id}`);
      } else {
        console.error(colorize('\n✓ 所有任务已完成', 'green'));
      }
      return;
    }
  }

  const meta = tasks.meta || {};
  let step = null;

  for (const phase of tasks.phases) {
    step = phase.steps.find(s => s.id === stepId);
    if (step) break;
  }

  if (!step) {
    console.error(colorize(`错误: 未找到任务 ${stepId}`, 'red'));
    return;
  }

  // 组装完整prompt
  const parts = [];

  // 1. 系统角色（来自meta）
  if (meta.systemPrompt) {
    parts.push(`## 系统角色\n${meta.systemPrompt}`);
  }

  // 2. 项目背景（来自meta）
  if (meta.projectContext) {
    parts.push(`## 项目背景\n${meta.projectContext}`);
  }

  // 3. 约束条件（来自meta）
  if (meta.constraints && meta.constraints.length > 0) {
    parts.push(`## 约束条件\n${meta.constraints.map(c => `- ${c}`).join('\n')}`);
  }

  // 4. 当前任务上下文
  parts.push(`## 当前任务\n【步骤】${step.id}: ${step.name}\n【目标】${step.description}`);

  // 5. 步骤特定的prompt
  if (step.prompt) {
    if (step.prompt.systemPrompt) {
      parts.push(`## 专家角色\n${step.prompt.systemPrompt}`);
    }
    if (step.prompt.context) {
      parts.push(`## 任务上下文\n${step.prompt.context}`);
    }
    if (step.prompt.task) {
      parts.push(`## 具体任务\n${step.prompt.task}`);
    }
  }

  // 6. 验证标准
  if (step.validation && step.validation.length > 0) {
    parts.push(`## 验证标准\n${step.validation.map((v, i) => `- [ ] ${v}`).join('\n')}`);
  }

  // 7. 前置依赖文件
  if (meta.prerequisiteFiles && meta.prerequisiteFiles.length > 0) {
    parts.push(`## 前置依赖文件\n请先阅读以下文件以了解现有架构：\n${meta.prerequisiteFiles.map(f => `- ${f}`).join('\n')}`);
  }

  // 8. 工作流
  if (meta.workflow) {
    parts.push(`## 工作流`);
    if (meta.workflow.preTask) {
      parts.push(`前置任务：\n${meta.workflow.preTask.map(t => `- \`${t}\``).join('\n')}`);
    }
    parts.push(`后置任务（按顺序执行）：
\`\`\`bash
# 1. 运行测试
${step.testCommand || 'npm test --run'}

# 2. 验证通过后，标记任务完成
node .claude/refactor-task.js complete ${step.id}

# 3. 提交代码（自行决定提交信息）
git add .
git commit -m "..."
\`\`\`

做完后停下来。`);
  }

  // 输出组装好的prompt（直接输出，不带颜色）
  console.log(parts.join('\n\n'));
}

function resetCommand(stepId) {
  if (!stepId) {
    console.error(colorize('错误: 请提供step-id 或使用 --all', 'red'));
    console.log('用法: node refactor-task.js reset <step-id>');
    console.log('      node refactor-task.js reset --all');
    return;
  }

  const tasks = loadTasks();

  if (stepId === '--all') {
    // 重置所有任务
    for (const phase of tasks.phases) {
      phase.status = 'pending';
      delete phase.completedAt;
      for (const step of phase.steps) {
        step.status = 'pending';
        delete step.completedAt;
      }
    }
    tasks.currentPhase = null;
    tasks.currentStep = null;
    saveTasks(tasks);
    console.log(colorize('\n✓ 已重置所有任务状态', 'green'));
    return;
  }

  // 重置指定任务
  for (const phase of tasks.phases) {
    for (const step of phase.steps) {
      if (step.id === stepId) {
        const oldStatus = step.status;
        step.status = 'pending';
        delete step.completedAt;

        // 如果是当前任务，清除current
        if (tasks.currentStep === stepId) {
          tasks.currentStep = null;
          tasks.currentPhase = null;
        }

        // 更新phase状态
        if (phase.status === 'completed') {
          phase.status = 'in_progress';
          delete phase.completedAt;
        }

        saveTasks(tasks);
        console.log(colorize(`\n✓ 已重置任务 ${stepId}: ${step.name}`, 'green'));
        console.log(colorize(`  原状态: ${oldStatus} → 新状态: pending`, 'dim'));

        // 显示依赖该任务的其他任务
        const dependentTasks = [];
        for (const p of tasks.phases) {
          for (const s of p.steps) {
            if (s.blockedBy?.includes(stepId)) {
              dependentTasks.push(s.id);
            }
          }
        }
        if (dependentTasks.length > 0) {
          console.log(colorize('\n⚠️  注意: 以下任务依赖此任务:', 'yellow'));
          dependentTasks.forEach(id => console.log(`    - ${id}`));
        }

        return;
      }
    }
  }

  console.error(colorize(`错误: 未找到任务 ${stepId}`, 'red'));
}

// 主命令处理
const command = process.argv[2];
const arg = process.argv[3];

switch (command) {
  case 'list':
    listCommand();
    break;
  case 'current':
    currentCommand();
    break;
  case 'next':
    nextCommand();
    break;
  case 'start':
    startCommand(arg);
    break;
  case 'complete':
    completeCommand(arg);
    break;
  case 'verify':
    verifyCommand(arg);
    break;
  case 'progress':
    progressCommand();
    break;
  case 'validate':
    validateCommand(arg);
    break;
  case 'prompt':
    promptCommand(arg);
    break;
  case 'reset':
    resetCommand(arg);
    break;
  default:
    console.log('AI Prompt Assembly Refactor Task Runner');
    console.log('');
    console.log('用法: node refactor-task.js <command> [args]');
    console.log('');
    console.log('命令:');
    console.log('  list              显示所有任务');
    console.log('  current           显示当前任务');
    console.log('  next              显示下一个待执行任务');
    console.log('  start <step-id>   开始执行指定任务');
    console.log('  complete <step-id> 标记任务完成');
    console.log('  verify <step-id>  运行测试验证');
    console.log('  progress          显示整体进度');
    console.log('  validate <step-id> 验证任务输出');
    console.log('  prompt [step-id]  输出组装好的完整prompt（用于/loop）');
    console.log('  reset <step-id>   重置任务状态为pending（回退用）');
    console.log('  reset --all       重置所有任务状态');
    console.log('');
    console.log('示例:');
    console.log('  node refactor-task.js start p1-s1');
    console.log('  node refactor-task.js prompt        # 输出当前任务的prompt');
    console.log('  node refactor-task.js prompt p1-s1  # 输出指定任务的prompt');
    console.log('  node refactor-task.js verify p1-s1');
    console.log('  node refactor-task.js complete p1-s1');
    console.log('  node refactor-task.js reset p1-s1   # 重置p1-s1状态');
}
