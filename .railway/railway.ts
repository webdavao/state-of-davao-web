import {
  defineRailway,
  github,
  preserve,
  project,
  service,
  volume,
} from "railway/iac";

export const partial = "state-of-davao-web";

export default defineRailway(() => {
  const data = volume("state-of-davao-web-volume", {
    region: "asia-southeast1-eqsg3a",
    sizeMB: 50000,
  });

  const stateOfDavaoWeb = service("state-of-davao-web", {
    source: github("webdavao/state-of-davao-web", {
      branch: "master",
      checkSuites: false,
    }),
    build: {
      buildEnvironment: "V3",
      builder: "DOCKERFILE",
      dockerfilePath: "/backend/Dockerfile",
    },
    replicas: { "asia-southeast1-eqsg3a": 1 },
    deploy: {
      limitOverride: { containers: { cpu: 2, memoryBytes: 2000000000 } },
      sleepApplication: true,
    },
    domains: [
      { domain: "state.webdavao.org", port: 8090 },
      { domain: "survey.webdavao.org", port: 8090 },
    ],
    env: {
      VITE_BADGE_CLAIM_URL: preserve(),
      VITE_FIREBASE_API_KEY: preserve(),
      VITE_FIREBASE_APP_ID: preserve(),
      VITE_FIREBASE_AUTH_DOMAIN: preserve(),
      VITE_FIREBASE_MEASUREMENT_ID: preserve(),
      VITE_FIREBASE_MESSAGING_SENDER_ID: preserve(),
      VITE_FIREBASE_PROJECT_ID: preserve(),
      VITE_FIREBASE_STORAGE_BUCKET: preserve(),
      VITE_POCKETBASE_URL: preserve(),
      VITE_SURVEY_EDITION: preserve(),
    },
    volumeMounts: {
      "/pb/pb_data": data,
    },
  });

  return project("side-projects", {
    variables: { managed: true },
    resources: [stateOfDavaoWeb, data],
  });
});
