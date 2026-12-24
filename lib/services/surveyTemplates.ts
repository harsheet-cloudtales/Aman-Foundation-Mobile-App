import { api } from "@/lib/api";

export interface SurveyTemplateSummary {
  key: string;
  label: string;
  description: string;
  icon: string;
  questionCount: number;
  customized: boolean;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

interface Envelope<T> {
  success?: boolean;
  data: T;
  error?: string;
}

export const surveyTemplateApi = {
  list: () => api.get<Envelope<SurveyTemplateSummary[]>>("/api/survey-templates"),
  get: (key: string) => api.get<Envelope<any>>(`/api/survey-templates/${key}`),
  save: (key: string, config: any) =>
    api.put<Envelope<any>>(`/api/survey-templates/${key}`, { config }),
  reset: (key: string) =>
    api.del<Envelope<unknown>>(`/api/survey-templates/${key}`),
};
