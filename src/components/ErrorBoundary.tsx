import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let friendly = 'Ocorreu um problema inesperado ao carregar esta página.';
    if (error.message.includes('Quota exceeded')) {
      friendly = 'O limite diário do banco de dados foi atingido temporariamente. Tente novamente amanhã.';
    } else if (error.message.includes('Missing or insufficient permissions')) {
      friendly = 'Este link parece inválido ou sem permissão de acesso. Verifique o endereço recebido.';
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Papelzinho de Natal ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F4EE] flex items-center justify-center px-6 py-12">
          <div className="max-w-md w-full paper-sheet border border-[#DDD5C7] rounded-2xl p-8 text-center">
            <p className="text-xs tracking-widest uppercase text-[#57605A] mb-3">
              Papelzinho de Natal
            </p>
            <h1 className="text-2xl font-semibold text-[#1A211D] mb-3">
              Algo interrompeu a abertura
            </h1>
            <p className="text-sm text-[#57605A] leading-relaxed mb-6">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 rounded-xl bg-[#1B3B2B] text-[#FBF9F5] text-sm font-medium hover:bg-[#132B1F] transition-colors cursor-pointer"
            >
              Recarregar página
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
