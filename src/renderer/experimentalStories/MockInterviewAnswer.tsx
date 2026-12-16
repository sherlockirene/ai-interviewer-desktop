// 模拟面试回答区直接使用复习页的正式编辑器和语音控件。
import { useState } from 'react';
import { CandidateAnswerEditor } from 'renderer/features/interview/ui/replayReview/CandidateAnswerEditor';
import { PracticeAutoAnswerContext } from 'renderer/features/reviewPlan/ui/practice/PracticeAutoAnswerContext';
import { PracticeSpeechControls } from 'renderer/features/reviewPlan/ui/practice/PracticeSpeechControls';
interface Props {
  answer: string;
  draft: string;
  reading: boolean;
  listening: boolean;
  auto: boolean;
  onAuto: (value: boolean) => void;
  onToggle: () => void;
  onAnswer: (value: string) => void;
}
/** 仅传入本地模拟的语音状态，不连接设备。 */
export function MockInterviewAnswer({
  answer,
  draft,
  reading,
  listening,
  auto,
  onAuto,
  onToggle,
  onAnswer,
}: Props) {
  const [selectedDevice, setSelectedDevice] = useState('built-in');
  return (
    <PracticeAutoAnswerContext.Provider
      value={{ enabled: auto, setEnabled: onAuto, reading }}
    >
      <CandidateAnswerEditor
        cardId="mock-answer"
        layout="practice"
        title="你的回答"
        placeholder="输入回答，或开始语音作答"
        value={answer}
        partialTranscript={draft}
        acceptExternalAppend
        onDraftChange={(_, text) => onAnswer(text)}
        onSave={(_, text) => onAnswer(text)}
        audioEvidence={
          <PracticeSpeechControls
            speech={{
              availability: 'available',
              captureStatus: listening ? 'capturing' : 'stopped',
              devices: [
                {
                  id: 'built-in',
                  label: '内置麦克风',
                  selected: selectedDevice === 'built-in',
                },
                {
                  id: 'external',
                  label: '外置麦克风',
                  selected: selectedDevice === 'external',
                },
              ],
              mode: 'continuous_session',
              recognitionStatus: 'idle',
            }}
            onToggleCapture={onToggle}
            onSelectDevice={setSelectedDevice}
            onRetryAvailability={() => {}}
            onSubmitBufferedAudio={() => {}}
          />
        }
      />
    </PracticeAutoAnswerContext.Provider>
  );
}
