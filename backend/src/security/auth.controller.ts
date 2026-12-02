import {Controller,Get,Post,Body,Req,UseGuards,UnauthorizedException,ForbiddenException} from '@nestjs/common';
import {JwtService} from '@nestjs/jwt';
import {compare} from 'bcryptjs';
import {randomUUID} from 'node:crypto';
import {LoginFailureLimiter,normalizeLoginEmail} from '../auth.logic';
import {Database} from '../infrastructure/database';
import {LoginDto,DemoLoginDto} from '../contracts/dto';
import {JwtGuard} from './jwt.guard';
import {tokenDigest} from './session.logic';

import {demoAccessEnabled,demoAccount,isDemoAccount} from './demo-access';

const SESSION_MS=8*60*60*1000;

@Controller('auth')
export class AuthController {
  constructor(private db:Database,private jwt:JwtService){}
  private readonly attempts=new LoginFailureLimiter(10,15*60*1000);
  private readonly demoAttempts=new LoginFailureLimiter(30,15*60*1000);
  private async sessionFor(user:{id:string;name:string;email:string;role:string}){
    const token=await this.jwt.signAsync({sub:user.id,jti:randomUUID()},{expiresIn:'8h'});
    await this.db.authSession.create({data:{userId:user.id,tokenHash:tokenDigest(token),expiresAt:new Date(Date.now()+SESSION_MS)}});
    return {accessToken:token,user:{name:user.name,email:user.email,role:user.role}};
  }
  @Post('demo-login') async demoLogin(@Body() input:DemoLoginDto,@Req() req:any){
    if(!demoAccessEnabled())throw new ForbiddenException('Chế độ chọn vai trò demo chưa được bật.');
    const account=demoAccount(input.role);
    if(!account)throw new ForbiddenException('Vai trò demo không hợp lệ.');
    const ip=String(req.ip||req.socket?.remoteAddress||'unknown');
    if(this.demoAttempts.isBlocked(ip))throw new ForbiddenException('Quá nhiều lần chuyển vai trò. Thử lại sau 15 phút.');
    this.demoAttempts.recordFailure(ip);
    const user=await this.db.user.upsert({where:{email:account.email},update:{},create:{...account,passwordHash:'!demo-login-only'}});
    if(!user.active||user.role!==account.role||user.passwordHash!=='!demo-login-only')throw new ForbiddenException('Tài khoản demo không khả dụng.');
    return this.sessionFor(user);
  }

  @Get('status') async status(){
    const staffAccounts=await this.db.user.count({where:{active:true}});
    return {staffLoginAvailable:staffAccounts>0,publicPreviewAvailable:true,demoRoleAccess:demoAccessEnabled()};
  }

  @Post('login') async login(@Body() input:LoginDto,@Req() req:any){
    const ip=String(req.ip||req.socket?.remoteAddress||'unknown');
    const email=normalizeLoginEmail(input.email);
    const rateKey=ip+':'+email;
    const ipKey='ip:'+ip;
    // Prevent an attacker from bypassing account-specific throttling by changing emails.
    if(this.attempts.isBlocked(rateKey)||this.attempts.isBlocked(ipKey))
      throw new ForbiddenException('Too many failed sign-in attempts. Try again after 15 minutes.');
    const user=await this.db.user.findUnique({where:{email}});
    if(!user||!user.active||isDemoAccount(user.email)||user.role==='DEMO'||!await compare(input.password,user.passwordHash)){
      this.attempts.recordFailure(rateKey);
      this.attempts.recordFailure(ipKey);
      throw new UnauthorizedException('Incorrect email or password');
    }
    this.attempts.recordSuccess(rateKey);
    this.attempts.recordSuccess(ipKey);
    return this.sessionFor(user);
  }

  @Post('logout')
  @UseGuards(JwtGuard)
  async logout(@Req() req:any){
    const token=String(req.headers.authorization).slice(7);
    // Idempotent revocation: never disclose other sessions or a token digest.
    await this.db.authSession.updateMany({
      where:{tokenHash:tokenDigest(token),userId:req.user.id,revokedAt:null},
      data:{revokedAt:new Date()}
    });
    return {revoked:true};
  }
}
