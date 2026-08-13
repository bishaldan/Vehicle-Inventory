import { IsString, Length, MaxLength, MinLength } from "class-validator";

export class VerifyLoginChallengeDto {
  @IsString()
  @MinLength(32)
  @MaxLength(200)
  challengeToken!: string;

  @IsString()
  @Length(6, 6)
  code!: string;
}
