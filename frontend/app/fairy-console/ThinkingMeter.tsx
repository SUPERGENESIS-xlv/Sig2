import styles from "./thinking-meter.module.css";

const STAGES = ["PROMPT", "CONTEXT", "THINKING", "RENDER"];

type Props = {
  prompt: string;
  progress: number;
};

export default function ThinkingMeter({ prompt, progress }: Props) {
  const percentage = Math.round(Math.max(0, Math.min(100, progress)));
  const activeStage = Math.min(
    STAGES.length - 1,
    Math.floor(percentage / (100 / STAGES.length)),
  );
  const stageLabel = STAGES[activeStage];

  return (
    <div className={styles.meter}>
      <div className={styles.meterHeading}>
        <span>THINKING MODE / LOCAL MOTION</span>
        <b>{percentage}%</b>
      </div>
      <div className={styles.promptLine}>
        <span>WORKING PROMPT</span>
        <b title={prompt}>{prompt || "Waiting for a prompt"}</b>
      </div>
      <ol className={styles.stages} aria-label="Visual processing stages">
        {STAGES.map((stage, index) => (
          <li
            data-state={
              index < activeStage
                ? "complete"
                : index === activeStage
                  ? "active"
                  : "waiting"
            }
            aria-current={index === activeStage ? "step" : undefined}
            key={stage}
          >
            <i aria-hidden="true" />
            <span>{stage}</span>
          </li>
        ))}
      </ol>
      <div
        className={styles.track}
        role="progressbar"
        aria-label="Local thinking animation progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percentage}
        aria-valuetext={`${percentage}% · ${stageLabel}`}
      >
        <span style={{ width: `${percentage}%` }} />
      </div>
      <small>Timing is a visual cue only — not model tokens or GPU telemetry.</small>
    </div>
  );
}
