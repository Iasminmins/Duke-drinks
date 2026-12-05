export function validarCpfCnpj(valor: string): boolean {
  const documento = valor.replace(/\D/g, "");
  if (/^(\d)\1+$/.test(documento)) return false;

  if (documento.length === 11) {
    const digito = (base: string, pesoInicial: number) => {
      const soma = [...base].reduce((total, n, i) => total + Number(n) * (pesoInicial - i), 0);
      const resto = (soma * 10) % 11;
      return resto === 10 ? 0 : resto;
    };
    return digito(documento.slice(0, 9), 10) === Number(documento[9])
      && digito(documento.slice(0, 10), 11) === Number(documento[10]);
  }

  if (documento.length === 14) {
    const calcular = (base: string, pesos: number[]) => {
      const soma = [...base].reduce((total, n, i) => total + Number(n) * pesos[i], 0);
      const resto = soma % 11;
      return resto < 2 ? 0 : 11 - resto;
    };
    const primeiro = calcular(documento.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
    const segundo = calcular(documento.slice(0, 12) + primeiro, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
    return primeiro === Number(documento[12]) && segundo === Number(documento[13]);
  }

  return false;
}

export function mascaraCpfCnpj(valor: string): string {
  const d = valor.replace(/\D/g, "").slice(0, 14);
  if (d.length <= 11) return d.replace(/^(\d{3})(\d)/, "$1.$2").replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1-$2");
  return d.replace(/^(\d{2})(\d)/, "$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1/$2").replace(/(\d{4})(\d)/, "$1-$2");
}
