export {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { HttpException } from '@nestjs/common';
export class TooManyRequestsException extends HttpException {
  constructor() {
    super('操作太頻繁，請稍後再試', 429);
  }
}
