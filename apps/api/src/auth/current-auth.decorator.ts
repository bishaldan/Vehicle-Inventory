import { createParamDecorator, ExecutionContext } from "@nestjs/common";

export type CurrentAuth = {
  userId: string;
  sessionId: string;
};

export const CurrentAuthContext = createParamDecorator(
  (_data: unknown, context: ExecutionContext): CurrentAuth => {
    const request = context
      .switchToHttp()
      .getRequest<{ auth: CurrentAuth }>();

    return request.auth;
  },
);
