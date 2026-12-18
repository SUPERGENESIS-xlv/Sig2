using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.SceneManagement;

public static class Sig2DemoBuild
{
    public static void BuildAndroid()
    {
        const string scenePath = "Assets/Scenes/Sig2NfcDemo.unity";
        const string outputPath = "build/Sig2FairyDemo.apk";
        Directory.CreateDirectory("Assets/Scenes");
        Directory.CreateDirectory("build");

        var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
        var demo = new GameObject("Sig2NfcTimeline");
        demo.AddComponent<Sig2NfcTimelinePlayer>();
        if (!EditorSceneManager.SaveScene(scene, scenePath))
        {
            throw new InvalidOperationException("Could not save the demo scene.");
        }

        EditorBuildSettings.scenes = new[]
        {
            new EditorBuildSettingsScene(scenePath, true),
        };

        var options = new BuildPlayerOptions
        {
            scenes = new[] { scenePath },
            locationPathName = outputPath,
            target = BuildTarget.Android,
            options = BuildOptions.None,
        };

        BuildReport report = BuildPipeline.BuildPlayer(options);
        if (report.summary.result != BuildResult.Succeeded)
        {
            throw new InvalidOperationException(
                $"Android demo build failed: {report.summary.result} ({report.summary.totalErrors} errors)."
            );
        }

        Debug.Log($"Built local demo APK: {Path.GetFullPath(outputPath)}");
    }
}
