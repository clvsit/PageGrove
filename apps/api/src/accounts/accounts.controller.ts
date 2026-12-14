import { Body, Controller, Get, Inject, Post, Query } from '@nestjs/common';
import { accountListQuerySchema, createAccountRequestSchema } from '@pagegrove/contracts';
import { SiteRoles } from '../auth/auth.metadata';
import { parseInput } from '../common/application-error';
import { AccountsService } from './accounts.service';

@SiteRoles('admin')
@Controller('admin/users')
export class AccountsController {
  constructor(@Inject(AccountsService) private readonly accounts: AccountsService) {}
  @Get()
  list(@Query() query: unknown) {
    return this.accounts.list(parseInput(accountListQuerySchema, query).page);
  }
  @Post()
  create(@Body() body: unknown) {
    return this.accounts.create(parseInput(createAccountRequestSchema, body));
  }
}
