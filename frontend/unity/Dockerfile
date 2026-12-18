ARG UNITY_EDITOR_IMAGE=unityci/editor:ubuntu-6000.0.23f1-android-3
FROM ${UNITY_EDITOR_IMAGE}

WORKDIR /project
COPY . /project

ENV UNITY_EDITOR_PATH=/opt/unity/Editor/Unity
CMD ["/opt/unity/Editor/Unity", "-batchmode", "-nographics", "-quit", "-projectPath", "/project", "-executeMethod", "Sig2DemoBuild.BuildAndroid"]
