import type { AcceptanceCoverageGap } from 'renderer/dev/storybook/acceptanceEntryTypes';
// 中文：Docs 只读取矩阵生成导航与缺口，不挂载或重画产品界面。
import {
  ACCEPTANCE_GAPS,
  ACCEPTANCE_SCENES,
} from 'renderer/dev/storybook/fullApplicationAcceptanceMatrix';

/** 中文：入口缺口与状态缺口共用矩阵，精确入口必须可见。 */
const gaps: readonly AcceptanceCoverageGap[] = ACCEPTANCE_GAPS;

/** 中文：每个链接进入独立 Canvas，避免 Docs 多应用实例共享运行态。 */
export function AcceptanceMatrixDocs() {
  return (
    <>
      <p>
        场景数据是确定性的内存样例，业务状态和视觉由正式程序负责。同版本、数据、设置与窗口尺寸下进行对照；场景存在不代表已人工确认。
      </p>
      <table>
        <thead>
          <tr>
            <th>能力</th>
            <th>直达场景</th>
            <th>验收要点</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(ACCEPTANCE_SCENES).map(([id, scene]) => (
            <tr key={id}>
              <td>{scene.capability}</td>
              <td>
                <a href={`./?path=/story/${scene.storyId}`} target="_top">
                  {scene.label}
                </a>
              </td>
              <td>
                {'testSkipReason' in scene && scene.testSkipReason ? (
                  <p>
                    <strong>自动化验收暂缓：</strong>
                    {scene.testSkipReason}
                  </p>
                ) : null}
                {scene.checkpoint}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>明确的覆盖缺口</h2>
      <ul>
        {gaps.map(gap => (
          <li key={gap.capability}>
            <strong>{gap.capability}：</strong>
            {gap.reason}
            {gap.entry ? (
              <strong>
                （入口：
                {gap.entry.kind === 'route'
                  ? gap.entry.path
                  : gap.entry.section}
                ）
              </strong>
            ) : null}
          </li>
        ))}
      </ul>
      <h2>如何验收</h2>
      <p>
        先看固定场景，再检查明暗与较大字号。需要确认恢复动作时继续操作正式界面；点工具栏重新加载可恢复初始夹具。独立
        iframe 链接适合原尺寸查看。Interactions
        用于观察场景准备是否失败，不用来替代目视确认。
      </p>
    </>
  );
}
