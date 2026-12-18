using System;
using System.Collections;
using UnityEngine;
using UnityEngine.Events;

[Serializable]
public sealed class Sig2NfcTimeline
{
    public int schema_version;
    public int duration_ms;
    public Sig2NfcTimelineEvent[] events;
}

[Serializable]
public sealed class Sig2NfcTimelineEvent
{
    public int t_ms;
    public string type;
    public string label;
}

public sealed class Sig2NfcTimelinePlayer : MonoBehaviour
{
    [SerializeField] private UnityEvent<string> onStage = new UnityEvent<string>();

    private IEnumerator Start()
    {
        var fixture = Resources.Load<TextAsset>("sig2-nfc-demo");
        if (fixture == null)
        {
            throw new InvalidOperationException("Missing Resources/sig2-nfc-demo.json");
        }

        var timeline = JsonUtility.FromJson<Sig2NfcTimeline>(fixture.text);
        Validate(timeline);
        yield return Play(timeline);
    }

    private IEnumerator Play(Sig2NfcTimeline timeline)
    {
        var startedAt = Time.realtimeSinceStartup;
        foreach (var item in timeline.events)
        {
            var waitSeconds = item.t_ms / 1000f - (Time.realtimeSinceStartup - startedAt);
            if (waitSeconds > 0)
            {
                yield return new WaitForSecondsRealtime(waitSeconds);
            }

            Debug.Log($"SIG2_NFC_DEMO {item.t_ms}ms {item.type}: {item.label}");
            onStage.Invoke(item.type);
        }

        var remaining = timeline.duration_ms / 1000f - (Time.realtimeSinceStartup - startedAt);
        if (remaining > 0)
        {
            yield return new WaitForSecondsRealtime(remaining);
        }
    }

    private static void Validate(Sig2NfcTimeline timeline)
    {
        if (timeline == null || timeline.schema_version != 1 || timeline.duration_ms != 15000)
        {
            throw new InvalidOperationException("Unsupported Sig2 NFC demo timeline.");
        }

        if (timeline.events == null || timeline.events.Length == 0)
        {
            throw new InvalidOperationException("The demo timeline must contain events.");
        }

        var previousTime = -1;
        foreach (var item in timeline.events)
        {
            if (item == null || string.IsNullOrWhiteSpace(item.type) ||
                string.IsNullOrWhiteSpace(item.label) || item.t_ms < 0 ||
                item.t_ms < previousTime || item.t_ms > timeline.duration_ms)
            {
                throw new InvalidOperationException("The demo timeline contains an invalid or unordered event.");
            }

            previousTime = item.t_ms;
        }
    }
}
