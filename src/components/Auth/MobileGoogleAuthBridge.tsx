import React, { useEffect, useMemo, useState } from 'react';
import {
  browserPopupRedirectResolver,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
} from 'firebase/auth';
import { AlertCircle, ArrowLeft, CheckCircle2, Sparkles } from 'lucide-react';
import {
  createGoogleDriveAuthProvider,
  getFirebaseAuthInstance,
  mapGoogleAuthError,
  MOBILE_GOOGLE_AUTH_DEEP_LINK_PREFIX,
} from '../../services/googleDriveBackupService';
import { GoogleSignInButton } from '../Common/GoogleSignInButton';

const MOBILE_AUTH_NONCE_KEY = 'lifeedy_mobile_google_auth_nonce_v1';

function buildDeepLinkCallbackUrl(params: {
  nonce: string;
  accessToken?: string;
  uid?: string;
  name?: string | null;
  email?: string | null;
  photo?: string | null;
  error?: string;
}): string {
  const fragment = new URLSearchParams();
  fragment.set('nonce', params.nonce);
  if (params.error) {
    fragment.set('error', params.error);
  } else {
    if (params.accessToken) fragment.set('access_token', params.accessToken);
    if (params.uid) fragment.set('uid', params.uid);
    if (params.name) fragment.set('name', params.name);
    if (params.email) fragment.set('email', params.email);
    if (params.photo) fragment.set('photo', params.photo);
  }
  return `${MOBILE_GOOGLE_AUTH_DEEP_LINK_PREFIX}#${fragment.toString()}`;
}

export const MobileGoogleAuthBridge: React.FC = () => {
  const nonce = useMemo(() => {
    const queryNonce = new URLSearchParams(window.location.search).get('nonce') || '';
    if (/^[a-f0-9]{16,64}$/i.test(queryNonce)) return queryNonce;
    try {
      const stored = sessionStorage.getItem(MOBILE_AUTH_NONCE_KEY) || '';
      if (/^[a-f0-9]{16,64}$/i.test(stored)) return stored;
    } catch {
      // ignore storage errors
    }
    return '';
  }, []);

  const [isBusy, setIsBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [callbackUrl, setCallbackUrl] = useState<string | null>(null);

  const completeWithUserAndToken = (
    uid: string,
    displayName: string | null,
    email: string | null,
    photoURL: string | null,
    accessToken: string
  ) => {
    try {
      sessionStorage.removeItem(MOBILE_AUTH_NONCE_KEY);
    } catch {
      // ignore
    }
    const target = buildDeepLinkCallbackUrl({
      nonce,
      accessToken,
      uid,
      name: displayName,
      email,
      photo: photoURL,
    });
    setCallbackUrl(target);
    window.location.replace(target);
  };

  useEffect(() => {
    if (!nonce) return;
    let active = true;
    const auth = getFirebaseAuthInstance();
    setIsBusy(true);
    getRedirectResult(auth, browserPopupRedirectResolver)
      .then((result) => {
        if (!active || !result) return;
        const credential = GoogleAuthProvider.credentialFromResult(result);
        if (!credential?.accessToken) {
          setErrorMsg('O Google não retornou permissão de acesso ao Google Drive.');
          return;
        }
        completeWithUserAndToken(
          result.user.uid,
          result.user.displayName,
          result.user.email,
          result.user.photoURL,
          credential.accessToken
        );
      })
      .catch((err) => {
        if (active) setErrorMsg(mapGoogleAuthError(err));
      })
      .finally(() => {
        if (active) setIsBusy(false);
      });

    return () => {
      active = false;
    };
  }, [nonce]);

  const handleStartGoogleLogin = async () => {
    if (!nonce) {
      setErrorMsg('Solicitação inválida. Feche esta guia e tente novamente pelo aplicativo.');
      return;
    }

    setIsBusy(true);
    setErrorMsg(null);
    const auth = getFirebaseAuthInstance();
    const provider = createGoogleDriveAuthProvider();

    try {
      const result = await signInWithPopup(auth, provider, browserPopupRedirectResolver);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (!credential?.accessToken) {
        setErrorMsg('O Google autenticou a conta, mas não liberou acesso ao Google Drive.');
        return;
      }
      completeWithUserAndToken(
        result.user.uid,
        result.user.displayName,
        result.user.email,
        result.user.photoURL,
        credential.accessToken
      );
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          sessionStorage.setItem(MOBILE_AUTH_NONCE_KEY, nonce);
        } catch {
          // ignore
        }
        await signInWithRedirect(auth, provider, browserPopupRedirectResolver);
        return;
      }
      setErrorMsg(mapGoogleAuthError(err));
    } finally {
      setIsBusy(false);
    }
  };

  const cancelUrl = nonce
    ? buildDeepLinkCallbackUrl({
        nonce,
        error: 'Login cancelado antes de concluir a autenticação com o Google.',
      })
    : 'com.vidaorganizada.app://google-auth';

  return (
    <div className="min-h-screen bg-[#FAF7F2] dark:bg-[#13100E] text-[#1D1816] dark:text-[#F5EFE6] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#FFFFFF] dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522] rounded-3xl p-6 sm:p-7 shadow-sm space-y-5">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#A9442E] dark:bg-[#E07A5F] text-white dark:text-[#13100E] flex items-center justify-center">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h1 className="font-display text-base font-semibold text-[#1D1816] dark:text-[#F5EFE6]">
              Conectar Conta Google
            </h1>
            <p className="text-xs text-[#5C534E] dark:text-[#AFA69F]">
              Retorno seguro para o aplicativo Livedia
            </p>
          </div>
        </div>

        {callbackUrl ? (
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-start gap-2.5 text-xs text-emerald-800 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Conta autenticada! Se o aplicativo não abrir automaticamente, toque abaixo.</span>
            </div>
            <a
              href={callbackUrl}
              className="pressable w-full min-h-[46px] px-4 rounded-xl bg-[#A9442E] hover:bg-[#8E3624] text-white text-xs font-semibold flex items-center justify-center gap-2"
            >
              <span>Voltar ao Livedia</span>
            </a>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              Escolha sua conta Google para liberar acesso ao backup cifrado (<span className="font-mono">.lifeedy</span>) no seu Google Drive e retornar ao aplicativo.
            </p>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <GoogleSignInButton
              onClick={() => void handleStartGoogleLogin()}
              loading={isBusy}
              disabled={!nonce}
              label="Continuar com o Google"
              className="w-full"
            />

            <a
              href={cancelUrl}
              className="pressable w-full min-h-[42px] px-4 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Cancelar e voltar</span>
            </a>
          </div>
        )}
      </div>
    </div>
  );
};
