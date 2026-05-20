import { useState } from 'react';
import {
  Shield, Globe, Server, Database, ArrowRight, ArrowDown,
  Lock, RefreshCw, LogOut, User, Zap, Filter, CheckCircle,
  ChevronDown, ChevronUp, Code2, AlertTriangle
} from 'lucide-react';

type TabId = 'architecture' | 'gateway' | 'auth' | 'flow' | 'schema';

interface Endpoint {
  method: 'POST' | 'GET' | 'DELETE';
  path: string;
  routes_to: string;
  jwt_required: boolean;
  description: string;
}

interface Responsibility {
  icon: React.ReactNode;
  title: string;
  detail: string;
}

const ENDPOINTS: Endpoint[] = [
  { method: 'POST', path: '/api/auth/login',   routes_to: 'auth-service /login',   jwt_required: false, description: 'Validate credentials, issue JWT + refresh token' },
  { method: 'POST', path: '/api/auth/refresh', routes_to: 'auth-service /refresh', jwt_required: false, description: 'Rotate refresh token, issue new access token' },
  { method: 'POST', path: '/api/auth/logout',  routes_to: 'auth-service /logout',  jwt_required: false, description: 'Revoke refresh token, invalidate session' },
  { method: 'GET',  path: '/api/auth/me',      routes_to: 'auth-service /me',      jwt_required: true,  description: 'Return current user details from JWT claims' },
];

const GATEWAY_RESP: Responsibility[] = [
  { icon: <Globe size={18} />, title: 'Routing',          detail: 'Path + method predicates with RewritePath to internal URIs' },
  { icon: <Shield size={18} />, title: 'JWT Validation',  detail: 'Global filter validates Bearer token; public paths bypassed' },
  { icon: <Filter size={18} />, title: 'CORS',            detail: 'CorsWebFilter allows Angular origin with credentials' },
  { icon: <Zap size={18} />, title: 'Rate Limiting',      detail: 'Per-IP Bucket4j (Caffeine); configurable capacity & refill' },
  { icon: <CheckCircle size={18} />, title: 'Common Headers', detail: 'X-Request-Id, security headers on every response' },
  { icon: <User size={18} />, title: 'Tenant Extraction', detail: 'Tenant / Branch / Department from header, query, or JWT claims' },
];

const AUTH_RESP: Responsibility[] = [
  { icon: <Lock size={18} />, title: 'Credential Validation', detail: 'BCrypt-12 password comparison against stored hash' },
  { icon: <Shield size={18} />, title: 'JWT Generation',      detail: 'HS256 signed access token with tenant/branch/dept/roles' },
  { icon: <RefreshCw size={18} />, title: 'Refresh Token',    detail: 'Cryptographically-random token stored in Supabase DB' },
  { icon: <LogOut size={18} />, title: 'Token Revocation',    detail: 'Single token or full user session revocation on logout' },
  { icon: <User size={18} />, title: 'User Details',          detail: '/me reads user from DB using X-User-Id injected by gateway' },
];

const FLOW_STEPS = [
  { label: 'Angular', color: 'bg-rose-600', step: 'POST /api/auth/login  { username, password }' },
  { label: 'Gateway', color: 'bg-sky-600',  step: 'Rate-limit check → CORS → add common headers → route to auth-service' },
  { label: 'Auth',    color: 'bg-emerald-600', step: 'Validate password → generate JWT + refresh token → persist refresh token' },
  { label: 'Gateway', color: 'bg-sky-600',  step: 'Forward response + inject X-Request-Id, security response headers' },
  { label: 'Angular', color: 'bg-rose-600', step: 'Store accessToken in memory + refreshToken in httpOnly cookie' },
];

const PROTECTED_FLOW = [
  { label: 'Angular',  color: 'bg-rose-600',    step: 'GET /api/auth/me  Authorization: Bearer <accessToken>' },
  { label: 'Gateway',  color: 'bg-sky-600',     step: 'JwtAuthenticationFilter — validate signature, expiry, and claims' },
  { label: 'Gateway',  color: 'bg-sky-600',     step: 'Inject X-User-Id, X-Tenant-Id, X-Branch-Id, X-Department-Id from JWT' },
  { label: 'Auth /me', color: 'bg-emerald-600', step: 'Load user by X-User-Id from DB, return UserInfo JSON' },
];

function Badge({ method }: { method: string }) {
  const colors: Record<string, string> = {
    GET:    'bg-sky-100 text-sky-700 border border-sky-200',
    POST:   'bg-emerald-100 text-emerald-700 border border-emerald-200',
    DELETE: 'bg-rose-100 text-rose-700 border border-rose-200',
  };
  return (
    <span className={`text-xs font-bold font-mono px-2 py-0.5 rounded ${colors[method] ?? 'bg-gray-100 text-gray-600'}`}>
      {method}
    </span>
  );
}

function Tab({ id, label, active, onClick }: { id: TabId; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`px-5 py-2.5 text-sm font-medium rounded-lg transition-all duration-150 ${
        active
          ? 'bg-sky-600 text-white shadow-sm'
          : 'text-gray-500 hover:text-gray-800 hover:bg-gray-100'
      }`}
    >
      {label}
    </button>
  );
}

function CollapsibleCode({ title, code }: { title: string; code: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-gray-200 rounded-xl overflow-hidden">
      <button
        className="w-full flex items-center justify-between px-4 py-3 bg-gray-50 hover:bg-gray-100 transition-colors"
        onClick={() => setOpen(o => !o)}
      >
        <div className="flex items-center gap-2 text-sm font-medium text-gray-700">
          <Code2 size={15} className="text-gray-400" />
          {title}
        </div>
        {open ? <ChevronUp size={15} className="text-gray-400" /> : <ChevronDown size={15} className="text-gray-400" />}
      </button>
      {open && (
        <pre className="bg-gray-900 text-gray-100 text-xs p-4 overflow-x-auto leading-relaxed">
          <code>{code}</code>
        </pre>
      )}
    </div>
  );
}

const GATEWAY_FILTER_SNIPPET = `// JwtAuthenticationFilter.java (global, order = -100)
public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
    String path = exchange.getRequest().getPath().value();
    if (isPublicPath(path)) return chain.filter(exchange);   // skip /login, /refresh

    String token = extractBearer(exchange);
    Optional<Claims> claims = jwtUtil.validateAndExtract(token);
    if (claims.isEmpty()) return unauthorized(exchange);

    // Enrich downstream headers from JWT claims
    return chain.filter(exchange.mutate().request(r -> r.headers(h -> {
        h.set("X-User-Id",       claims.get().getSubject());
        h.set("X-Tenant-Id",     claims.get("tenantId", String.class));
        h.set("X-Branch-Id",     claims.get("branchId", String.class));
        h.set("X-Department-Id", claims.get("departmentId", String.class));
        h.set("X-User-Roles",    claims.get("roles").toString());
    })).build());
}`;

const RATE_LIMIT_SNIPPET = `// RateLimitFilter.java (global, order = -200)
// Per-IP Bucket4j backed by Caffeine (swap for Redis in cluster)
private Bucket newBucket(String key) {
    Bandwidth limit = Bandwidth.builder()
        .capacity(100)
        .refillGreedy(100, Duration.ofSeconds(60))
        .build();
    return Bucket.builder().addLimit(limit).build();
}

// Response headers expose remaining quota
exchange.getResponse().getHeaders()
    .set("X-Rate-Limit-Remaining",
         String.valueOf(bucket.getAvailableTokens()));`;

const LOGIN_SNIPPET = `// AuthService.java
public TokenResponse login(LoginRequest req, HttpServletRequest http) {
    AppUser user = userRepository.findByUsername(req.username())
        .filter(AppUser::isEnabled)
        .orElseThrow(() -> new UsernameNotFoundException("Invalid credentials"));

    if (!passwordEncoder.matches(req.password(), user.getPasswordHash()))
        throw new BadCredentialsException("Invalid credentials");

    String accessToken  = jwtService.generateAccessToken(user);
    RefreshToken refresh = refreshTokenService.create(
        user.getId(), resolveClientIp(http), http.getHeader("User-Agent"));

    return TokenResponse.of(accessToken, refresh.getTokenValue(),
        jwtService.accessTokenExpirySeconds(), UserInfo.from(user));
}`;

const JWT_GEN_SNIPPET = `// JwtService.java — access token generation
public String generateAccessToken(AppUser user) {
    Instant now    = Instant.now();
    Instant expiry = now.plusMillis(properties.getJwt().getAccessTokenExpiryMs());

    return Jwts.builder()
        .subject(user.getId().toString())
        .claim("username",     user.getUsername())
        .claim("tenantId",     user.getTenantId())
        .claim("branchId",     user.getBranchId())
        .claim("departmentId", user.getDepartmentId())
        .claim("roles",        List.copyOf(user.getRoles()))
        .issuedAt(Date.from(now))
        .expiration(Date.from(expiry))
        .signWith(signingKey())    // HMAC-SHA256
        .compact();
}`;

export default function App() {
  const [tab, setTab] = useState<TabId>('architecture');

  return (
    <div className="min-h-screen bg-gray-50 font-sans">
      {/* Header */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-sky-600 rounded-lg flex items-center justify-center">
              <Shield size={18} className="text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-gray-900 leading-tight">API Gateway + Auth Service</h1>
              <p className="text-xs text-gray-500">Spring Boot 3.2 · Java 17 · Spring Cloud Gateway · Supabase PostgreSQL</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-gray-500 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
            <AlertTriangle size={13} className="text-amber-500" />
            Internal — not exposed to the internet
          </div>
        </div>
      </header>

      {/* Tabs */}
      <div className="max-w-6xl mx-auto px-6 pt-6">
        <div className="flex gap-1 bg-gray-100 rounded-xl p-1 w-fit">
          {([
            ['architecture', 'Architecture'],
            ['gateway',      'Gateway'],
            ['auth',         'Auth Service'],
            ['flow',         'Request Flow'],
            ['schema',       'DB Schema'],
          ] as [TabId, string][]).map(([id, label]) => (
            <Tab key={id} id={id} label={label} active={tab === id} onClick={() => setTab(id)} />
          ))}
        </div>
      </div>

      <main className="max-w-6xl mx-auto px-6 py-8">

        {/* Architecture Tab */}
        {tab === 'architecture' && (
          <div className="space-y-8">
            <div className="bg-white rounded-2xl border border-gray-200 p-8">
              <h2 className="text-base font-semibold text-gray-800 mb-8">System Overview</h2>
              <div className="flex flex-col items-center gap-0">

                <div className="flex items-center gap-3 bg-rose-50 border-2 border-rose-200 rounded-xl px-6 py-4 w-72">
                  <div className="w-10 h-10 bg-rose-600 rounded-lg flex items-center justify-center flex-shrink-0">
                    <Globe size={20} className="text-white" />
                  </div>
                  <div>
                    <p className="font-semibold text-rose-800 text-sm">Angular Client</p>
                    <p className="text-xs text-rose-600">localhost:4200</p>
                  </div>
                </div>

                <div className="flex flex-col items-center py-2 gap-1">
                  <div className="w-px h-4 bg-gray-300" />
                  <ArrowDown size={14} className="text-gray-400" />
                  <span className="text-xs text-gray-400 italic">HTTP / HTTPS</span>
                  <div className="w-px h-4 bg-gray-300" />
                </div>

                <div className="bg-sky-50 border-2 border-sky-300 rounded-2xl p-6 w-[480px]">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 bg-sky-600 rounded-lg flex items-center justify-center flex-shrink-0">
                      <Shield size={20} className="text-white" />
                    </div>
                    <div>
                      <p className="font-semibold text-sky-800 text-sm">API Gateway</p>
                      <p className="text-xs text-sky-600">gateway-service · :8080 · Spring Cloud Gateway (reactive)</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {['JWT Validation', 'Rate Limiting', 'CORS', 'Routing', 'Common Headers', 'Tenant Ctx'].map(f => (
                      <div key={f} className="bg-sky-100 text-sky-700 rounded-lg px-2 py-1.5 text-xs font-medium text-center">
                        {f}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col items-center py-2 gap-1">
                  <div className="w-px h-4 bg-gray-300" />
                  <ArrowDown size={14} className="text-gray-400" />
                  <span className="text-xs text-gray-400 italic">Internal network only</span>
                  <div className="w-px h-4 bg-gray-300" />
                </div>

                <div className="bg-emerald-50 border-2 border-emerald-300 rounded-2xl p-6 w-[480px]">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 bg-emerald-600 rounded-lg flex items-center justify-center flex-shrink-0">
                      <Lock size={20} className="text-white" />
                    </div>
                    <div>
                      <p className="font-semibold text-emerald-800 text-sm">Auth Service</p>
                      <p className="text-xs text-emerald-600">auth-service · :8081 · Spring Boot Web (servlet)</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {['/login', '/refresh', '/logout', '/me', 'JWT Gen', 'Token Store'].map(f => (
                      <div key={f} className="bg-emerald-100 text-emerald-700 rounded-lg px-2 py-1.5 text-xs font-medium text-center">
                        {f}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col items-center py-2 gap-1">
                  <div className="w-px h-4 bg-gray-300" />
                  <ArrowDown size={14} className="text-gray-400" />
                  <span className="text-xs text-gray-400 italic">JPA / PostgreSQL (Supabase)</span>
                  <div className="w-px h-4 bg-gray-300" />
                </div>

                <div className="flex items-center gap-3 bg-orange-50 border-2 border-orange-200 rounded-xl px-6 py-4 w-72">
                  <div className="w-10 h-10 bg-orange-500 rounded-lg flex items-center justify-center flex-shrink-0">
                    <Database size={20} className="text-white" />
                  </div>
                  <div>
                    <p className="font-semibold text-orange-800 text-sm">Supabase / PostgreSQL</p>
                    <p className="text-xs text-orange-600">app_users · app_user_roles · refresh_tokens</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Endpoint table */}
            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="px-6 py-4 border-b border-gray-100">
                <h2 className="text-base font-semibold text-gray-800">Endpoint Routing Map</h2>
              </div>
              <div className="divide-y divide-gray-100">
                {ENDPOINTS.map(ep => (
                  <div key={ep.path} className="px-6 py-4 flex items-start gap-4">
                    <div className="w-16 flex-shrink-0 pt-0.5">
                      <Badge method={ep.method} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3 flex-wrap">
                        <code className="text-sm font-mono text-gray-800">{ep.path}</code>
                        <ArrowRight size={14} className="text-gray-400 flex-shrink-0" />
                        <code className="text-sm font-mono text-sky-700">{ep.routes_to}</code>
                        {ep.jwt_required && (
                          <span className="text-xs bg-amber-100 text-amber-700 border border-amber-200 rounded px-1.5 py-0.5 font-medium">
                            JWT required
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 mt-1">{ep.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Gateway Tab */}
        {tab === 'gateway' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-gray-200 p-6">
              <h2 className="text-base font-semibold text-gray-800 mb-5">Gateway Responsibilities</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {GATEWAY_RESP.map(r => (
                  <div key={r.title} className="flex gap-3 p-4 bg-gray-50 rounded-xl border border-gray-100">
                    <div className="w-8 h-8 bg-sky-100 text-sky-600 rounded-lg flex items-center justify-center flex-shrink-0">
                      {r.icon}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-800">{r.title}</p>
                      <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{r.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 p-6">
              <h2 className="text-base font-semibold text-gray-800 mb-4">Filter Chain Order (lowest order runs first)</h2>
              <div className="flex flex-col gap-2">
                {[
                  { order: 'Highest',  name: 'CommonHeadersFilter',      desc: 'X-Request-Id, security response headers' },
                  { order: '+10',      name: 'TenantContextFilter',       desc: 'Extract tenant/branch/dept from header or query param' },
                  { order: '-200',     name: 'RateLimitFilter',           desc: 'Per-IP Bucket4j token bucket' },
                  { order: '-100',     name: 'JwtAuthenticationFilter',   desc: 'Validate Bearer JWT, inject X-User-Id etc.' },
                  { order: 'Default', name: 'Spring Cloud Gateway Route', desc: 'Proxy to auth-service with RewritePath' },
                ].map((f, i) => (
                  <div key={f.name} className="flex items-center gap-3">
                    <div className="w-16 text-right flex-shrink-0">
                      <span className="text-xs font-mono text-gray-400">{f.order}</span>
                    </div>
                    <div className="w-px h-6 bg-gray-200 flex-shrink-0" />
                    <div className="flex-1 flex items-center gap-3 bg-gray-50 rounded-lg px-4 py-2.5 border border-gray-100">
                      <span className="w-5 h-5 bg-sky-600 text-white text-xs rounded-full flex items-center justify-center font-bold flex-shrink-0">{i + 1}</span>
                      <span className="text-sm font-mono font-medium text-gray-800 flex-shrink-0">{f.name}</span>
                      <span className="text-xs text-gray-500">{f.desc}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-3">
              <h2 className="text-base font-semibold text-gray-800">Code Snippets</h2>
              <CollapsibleCode title="JwtAuthenticationFilter.java — core logic" code={GATEWAY_FILTER_SNIPPET} />
              <CollapsibleCode title="RateLimitFilter.java — Bucket4j setup" code={RATE_LIMIT_SNIPPET} />
            </div>
          </div>
        )}

        {/* Auth Service Tab */}
        {tab === 'auth' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-gray-200 p-6">
              <h2 className="text-base font-semibold text-gray-800 mb-5">Auth Service Responsibilities</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {AUTH_RESP.map(r => (
                  <div key={r.title} className="flex gap-3 p-4 bg-gray-50 rounded-xl border border-gray-100">
                    <div className="w-8 h-8 bg-emerald-100 text-emerald-600 rounded-lg flex items-center justify-center flex-shrink-0">
                      {r.icon}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-800">{r.title}</p>
                      <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{r.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 p-6">
              <h2 className="text-base font-semibold text-gray-800 mb-4">JWT Claims Forwarded by Gateway</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200">
                      {['Claim', 'Value', 'Gateway header'].map(h => (
                        <th key={h} className="text-left py-2.5 px-4 font-semibold text-gray-600 text-xs uppercase tracking-wide">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {[
                      ['sub',          'user UUID',                   'X-User-Id'],
                      ['username',     'login name',                  '—'],
                      ['tenantId',     'tenant discriminator',        'X-Tenant-Id'],
                      ['branchId',     'branch discriminator',        'X-Branch-Id'],
                      ['departmentId', 'department discriminator',    'X-Department-Id'],
                      ['roles',        '["ROLE_ADMIN","ROLE_USER"]',  'X-User-Roles'],
                      ['iat / exp',    'issued-at / expiry (epoch)',  '—'],
                    ].map(([claim, value, header]) => (
                      <tr key={claim} className="hover:bg-gray-50">
                        <td className="py-2.5 px-4 font-mono text-gray-800 text-xs">{claim}</td>
                        <td className="py-2.5 px-4 text-gray-600 text-xs">{value}</td>
                        <td className="py-2.5 px-4 font-mono text-sky-700 text-xs">{header}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-3">
              <h2 className="text-base font-semibold text-gray-800">Code Snippets</h2>
              <CollapsibleCode title="AuthService.java — login flow" code={LOGIN_SNIPPET} />
              <CollapsibleCode title="JwtService.java — token generation" code={JWT_GEN_SNIPPET} />
            </div>
          </div>
        )}

        {/* Request Flow Tab */}
        {tab === 'flow' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-gray-200 p-6">
              <h2 className="text-base font-semibold text-gray-800 mb-6">Login Flow</h2>
              <div className="space-y-3">
                {FLOW_STEPS.map((s, i) => (
                  <div key={i} className="flex items-start gap-4">
                    <div className={`${s.color} text-white text-xs font-bold rounded-lg px-3 py-2 w-20 text-center flex-shrink-0 leading-tight`}>
                      {s.label}
                    </div>
                    <div className="flex-1 bg-gray-50 rounded-xl border border-gray-100 px-4 py-2.5 text-sm text-gray-700">
                      {s.step}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 p-6">
              <h2 className="text-base font-semibold text-gray-800 mb-6">Protected Request Flow — GET /api/auth/me</h2>
              <div className="space-y-3">
                {PROTECTED_FLOW.map((s, i) => (
                  <div key={i} className="flex items-start gap-4">
                    <div className={`${s.color} text-white text-xs font-bold rounded-lg px-3 py-2 w-20 text-center flex-shrink-0 leading-tight`}>
                      {s.label}
                    </div>
                    <div className="flex-1 bg-gray-50 rounded-xl border border-gray-100 px-4 py-2.5 text-sm text-gray-700">
                      {s.step}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 p-6">
              <h2 className="text-base font-semibold text-gray-800 mb-4">Token Lifecycle</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-sky-50 border border-sky-100 rounded-xl">
                  <p className="text-sm font-semibold text-sky-800 mb-2">Access Token (JWT)</p>
                  <ul className="text-xs text-sky-700 space-y-1 list-disc list-inside">
                    <li>Short-lived: 15 minutes</li>
                    <li>Store in memory only, never localStorage</li>
                    <li>Carries all claims needed by downstream services</li>
                    <li>Validated at gateway — auth-service trusts X-User-Id for /me</li>
                  </ul>
                </div>
                <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-xl">
                  <p className="text-sm font-semibold text-emerald-800 mb-2">Refresh Token</p>
                  <ul className="text-xs text-emerald-700 space-y-1 list-disc list-inside">
                    <li>Long-lived: 7 days</li>
                    <li>Opaque 48-byte URL-safe base64 string</li>
                    <li>Persisted in Supabase refresh_tokens table</li>
                    <li>Rotated on every use (previous token revoked immediately)</li>
                    <li>All tokens for a user revoked on logout</li>
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* DB Schema Tab */}
        {tab === 'schema' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="px-6 py-4 bg-orange-50 border-b border-orange-100 flex items-center gap-2">
                <Database size={16} className="text-orange-600" />
                <h2 className="text-base font-semibold text-orange-800">app_users</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200">
                      {['Column', 'Type', 'Constraints', 'Notes'].map(h => (
                        <th key={h} className="text-left py-2.5 px-4 font-semibold text-gray-600 text-xs uppercase tracking-wide">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {[
                      ['id',            'uuid',        'PK DEFAULT gen_random_uuid()', ''],
                      ['username',      'text',        'NOT NULL, UNIQUE',             'Login name'],
                      ['password_hash', 'text',        'NOT NULL',                     'BCrypt-12 — NEVER expose via API'],
                      ['full_name',     'text',        '',                             ''],
                      ['email',         'text',        '',                             ''],
                      ['tenant_id',     'text',        '',                             'Multi-tenancy discriminator'],
                      ['branch_id',     'text',        '',                             ''],
                      ['department_id', 'text',        '',                             ''],
                      ['enabled',       'boolean',     'NOT NULL DEFAULT true',        'Soft disable'],
                      ['created_at',    'timestamptz', 'NOT NULL DEFAULT now()',       'Immutable'],
                      ['updated_at',    'timestamptz', 'NOT NULL DEFAULT now()',       'Trigger maintained'],
                    ].map(([col, type, constraints, notes]) => (
                      <tr key={col} className="hover:bg-gray-50">
                        <td className="py-2.5 px-4 font-mono text-gray-800 text-xs font-medium">{col}</td>
                        <td className="py-2.5 px-4 font-mono text-sky-700 text-xs">{type}</td>
                        <td className="py-2.5 px-4 text-gray-500 text-xs">{constraints}</td>
                        <td className="py-2.5 px-4 text-gray-500 text-xs italic">{notes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="px-6 py-4 bg-orange-50 border-b border-orange-100 flex items-center gap-2">
                <Database size={16} className="text-orange-600" />
                <h2 className="text-base font-semibold text-orange-800">refresh_tokens</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200">
                      {['Column', 'Type', 'Constraints', 'Notes'].map(h => (
                        <th key={h} className="text-left py-2.5 px-4 font-semibold text-gray-600 text-xs uppercase tracking-wide">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {[
                      ['id',           'uuid',        'PK DEFAULT gen_random_uuid()',    ''],
                      ['token_value',  'text',        'NOT NULL, UNIQUE',                '48-byte URL-safe base64'],
                      ['user_id',      'uuid',        'NOT NULL, FK → app_users.id',     'Cascade delete'],
                      ['expires_at',   'timestamptz', 'NOT NULL',                        '7 days from issuance'],
                      ['revoked',      'boolean',     'NOT NULL DEFAULT false',          'Set on logout or rotation'],
                      ['issued_to_ip', 'text',        '',                                'Audit trail'],
                      ['user_agent',   'text',        '',                                'Audit trail'],
                      ['created_at',   'timestamptz', 'NOT NULL DEFAULT now()',          'Immutable'],
                    ].map(([col, type, constraints, notes]) => (
                      <tr key={col} className="hover:bg-gray-50">
                        <td className="py-2.5 px-4 font-mono text-gray-800 text-xs font-medium">{col}</td>
                        <td className="py-2.5 px-4 font-mono text-sky-700 text-xs">{type}</td>
                        <td className="py-2.5 px-4 text-gray-500 text-xs">{constraints}</td>
                        <td className="py-2.5 px-4 text-gray-500 text-xs italic">{notes}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 p-6">
              <h2 className="text-base font-semibold text-gray-800 mb-4">Row Level Security Policies</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  { table: 'app_users',      policy: 'Users can view their own record', via: 'auth.uid()::text = id::text' },
                  { table: 'app_user_roles', policy: 'Users can view their own roles',  via: 'EXISTS (SELECT 1 FROM app_users ...)' },
                  { table: 'refresh_tokens', policy: 'No direct client access',         via: 'auth-service connects with service-role key (bypasses RLS)' },
                ].map(r => (
                  <div key={r.table} className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                    <p className="font-mono text-xs text-orange-700 font-semibold mb-1">{r.table}</p>
                    <p className="text-xs text-gray-800 font-medium mb-1">{r.policy}</p>
                    <p className="text-xs text-gray-500 font-mono leading-relaxed">{r.via}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

      </main>
    </div>
  );
}
