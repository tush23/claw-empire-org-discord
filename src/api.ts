import * as core from "./api/core";
import * as connectors from "./api/connectors";
import * as messaging from "./api/messaging-runtime-oauth";
import * as organization from "./api/organization-projects";
import * as providers from "./api/providers-reports-github";
import * as workflow from "./api/workflow-skills-subtasks";

export const api = {
  ...core,
  ...connectors,
  ...messaging,
  ...organization,
  ...providers,
  ...workflow,
};

export * from "./api/core";
export * from "./api/connectors";
export * from "./api/messaging-runtime-oauth";
export * from "./api/organization-projects";
export * from "./api/providers-reports-github";
export * from "./api/workflow-skills-subtasks";
