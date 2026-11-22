FROM node:22-bookworm
USER root
RUN apt-get update && apt-get install -y --no-install-recommends \
    openjdk-17-jdk-headless ca-certificates curl unzip zip python3 python3-pip \
  && rm -rf /var/lib/apt/lists/*
ENV JAVA_HOME=/usr/lib/jvm/java-17-openjdk-amd64
RUN chmod 755 /usr/lib/jvm/java-17-openjdk-amd64/bin/java /usr/lib/jvm/java-17-openjdk-amd64/lib/jspawnhelper
ENV ANDROID_HOME=/opt/android-sdk
ENV ANDROID_SDK_ROOT=/opt/android-sdk
ENV GRADLE_USER_HOME=/opt/aryanzz-gradle-cache
RUN mkdir -p /opt/android-sdk/cmdline-tools /opt/gradle-install /opt/aryanzz-gradle-cache \
 && curl -fSL --retry 3 https://dl.google.com/android/repository/commandlinetools-linux-15859902_latest.zip -o /tmp/android-tools.zip \
 && echo "4e4c464f145a7512b57d088ac6c278c03c9eea610886b35a5e0804e74eedf583  /tmp/android-tools.zip" | sha256sum -c - \
 && unzip -q /tmp/android-tools.zip -d /opt/android-sdk/cmdline-tools \
 && mv /opt/android-sdk/cmdline-tools/cmdline-tools /opt/android-sdk/cmdline-tools/latest \
 && rm /tmp/android-tools.zip \
 && curl -fSL --retry 3 https://services.gradle.org/distributions/gradle-8.12.1-bin.zip -o /tmp/gradle.zip \
 && unzip -q /tmp/gradle.zip -d /opt/gradle-install \
 && ln -s /opt/gradle-install/gradle-8.12.1 /opt/gradle \
 && rm /tmp/gradle.zip
ENV PATH="/opt/android-sdk/cmdline-tools/latest/bin:/opt/android-sdk/platform-tools:/opt/gradle/bin:$PATH"
RUN yes | sdkmanager --sdk_root=/opt/android-sdk --licenses >/dev/null \
 && sdkmanager --sdk_root=/opt/android-sdk "platforms;android-35" "build-tools;35.0.0" "platform-tools"
# Cache Maven + Android Gradle Plugin dependencies during Docker build.
# Runtime remains offline: users supply source, never arbitrary Gradle scripts.
COPY integrations/apk-builder/warmup /opt/warmup
RUN cd /opt/warmup && gradle --no-daemon --console=plain :app:assembleDebug
# Reuse the compiled WebView Activity in live HTML/CSS/JS APK jobs.
RUN mkdir -p /opt/aryanzz-runtime \
 && unzip -j -o /opt/warmup/app/build/outputs/apk/debug/app-debug.apk 'classes*.dex' -d /opt/aryanzz-runtime \
 && test -s /opt/aryanzz-runtime/classes.dex \
 && grep -a -l 'Lapp/aryanzz/warmup/MainActivity;' /opt/aryanzz-runtime/classes*.dex >/dev/null \
 && keytool -genkeypair -noprompt -keystore /opt/aryanzz-runtime/debug.keystore \
   -storepass android -keypass android -alias androiddebugkey -keyalg RSA \
   -keysize 2048 -validity 3650 -dname "CN=ARYANZZ Debug,O=ARYANZZ,C=ID" \
 && chmod 644 /opt/aryanzz-runtime/classes*.dex /opt/aryanzz-runtime/debug.keystore
# Chaquopy runtime is pre-built and cached so user-supplied Python is never
# executed as part of the Docker image build or privileged Gradle script.
COPY integrations/apk-builder/warmup-python /opt/warmup-python
RUN cd /opt/warmup-python && gradle --no-daemon --console=plain :app:assembleDebug \
 && rm -rf /opt/warmup /opt/warmup-python /opt/aryanzz-gradle-cache/daemon \
 && mkdir -p /tmp/aryanzz-apk-jobs \
 && useradd --create-home --uid 10001 apk \
 && chown -R apk:apk /opt/aryanzz-gradle-cache /tmp/aryanzz-apk-jobs
COPY integrations/apk-builder/server.cjs /app/server.cjs
COPY integrations/apk-builder/direct-webview.cjs /app/direct-webview.cjs
WORKDIR /app
USER apk
EXPOSE 3000
CMD ["node","/app/server.cjs"]
