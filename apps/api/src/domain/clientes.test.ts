import { describe, expect, it } from 'vitest';
import {
  createClienteSchema,
  createContactoSchema,
  createOperacionSchema,
  normalizeCodigoPrefijo,
  normalizeOptionalText,
  normalizeRucDni,
  updateClienteSchema,
  updateOperacionSchema,
} from './clientes.js';

describe('domain/clientes — validaciones y normalización', () => {
  it('normaliza y valida RUC de 11 dígitos y DNI de 8 dígitos', () => {
    expect(normalizeRucDni('  20100181167  ')).toBe('20100181167');

    const rucValido = createClienteSchema.parse({
      rucDni: ' 20100181167 ',
      codigoPrefijo: ' g4s ',
      ubigeoDistInei: '150101',
      razonSocial: '  G4S PERU S.A.C.  ',
      direccion: '   ',
    });

    expect(rucValido.rucDni).toBe('20100181167');
    expect(rucValido.codigoPrefijo).toBe('G4S');
    expect(rucValido.razonSocial).toBe('G4S PERU S.A.C.');
    expect(rucValido.direccion).toBeNull();
    expect(rucValido.activo).toBe(true);

    const dniValido = createClienteSchema.parse({
      rucDni: '45678912',
      codigoPrefijo: 'cli_01',
      ubigeoDistInei: '040101',
      razonSocial: 'Persona Natural Spot',
    });
    expect(dniValido.rucDni).toBe('45678912');
    expect(dniValido.codigoPrefijo).toBe('CLI_01');
  });

  it('rechaza RUC/DNI con longitud o caracteres inválidos y prefijos con espacios', () => {
    expect(
      createClienteSchema.safeParse({
        rucDni: '1234567',
        codigoPrefijo: 'ABC',
        ubigeoDistInei: '040101',
        razonSocial: 'Empresa Test',
      }).success,
    ).toBe(false);

    expect(
      createClienteSchema.safeParse({
        rucDni: '2010018116A',
        codigoPrefijo: 'ABC',
        ubigeoDistInei: '040101',
        razonSocial: 'Empresa Test',
      }).success,
    ).toBe(false);

    expect(
      createClienteSchema.safeParse({
        rucDni: '20100181167',
        codigoPrefijo: 'G4S PERU',
        ubigeoDistInei: '040101',
        razonSocial: 'Empresa Test',
      }).success,
    ).toBe(false);

    expect(normalizeCodigoPrefijo('  sdla-01 ')).toBe('SDLA-01');
    expect(normalizeOptionalText('')).toBeNull();
    expect(normalizeOptionalText(undefined)).toBeUndefined();
  });

  it('exige al menos un campo en updateClienteSchema y updateOperacionSchema', () => {
    expect(updateClienteSchema.safeParse({}).success).toBe(false);
    expect(updateOperacionSchema.safeParse({}).success).toBe(false);
    expect(updateClienteSchema.safeParse({ activo: false }).success).toBe(true);
  });

  it('valida diaCorteMensual en rango 1..31 o null para operaciones', () => {
    const valida = createOperacionSchema.parse({
      ubigeoDistInei: '070101',
      nombreOperacion: 'TALMA LIMA',
      ciudadSede: 'Callao',
      diaCorteMensual: 28,
      requiereOc: true,
      requiereHes: true,
    });
    expect(valida.diaCorteMensual).toBe(28);
    expect(valida.requiereOc).toBe(true);
    expect(valida.requiereOs).toBe(false);

    const sinCorte = createOperacionSchema.parse({
      ubigeoDistInei: '040101',
      nombreOperacion: 'SPOT EVENTUAL',
      ciudadSede: 'Arequipa',
      diaCorteMensual: null,
    });
    expect(sinCorte.diaCorteMensual).toBeNull();

    expect(
      createOperacionSchema.safeParse({
        ubigeoDistInei: '040101',
        nombreOperacion: 'SEDE INVALIDA',
        ciudadSede: 'Arequipa',
        diaCorteMensual: 0,
      }).success,
    ).toBe(false);

    expect(
      createOperacionSchema.safeParse({
        ubigeoDistInei: '040101',
        nombreOperacion: 'SEDE INVALIDA',
        ciudadSede: 'Arequipa',
        diaCorteMensual: 32,
      }).success,
    ).toBe(false);
  });

  it('valida tipo, email y operación opcional en contactos', () => {
    const contacto = createContactoSchema.parse({
      idOperacion: '',
      tipoContacto: 'VAL',
      nombre: 'Ana Torres',
      telefono: ' +51 999 000 111 ',
      email: ' ANA@CLIENTE.PE ',
    });

    expect(contacto.idOperacion).toBeNull();
    expect(contacto.email).toBe('ana@cliente.pe');
    expect(contacto.telefono).toBe('+51 999 000 111');

    expect(
      createContactoSchema.safeParse({
        tipoContacto: 'INVALIDO',
        nombre: 'Ana Torres',
      }).success,
    ).toBe(false);

    expect(
      createContactoSchema.safeParse({
        tipoContacto: 'COM',
        nombre: 'Ana Torres',
        email: 'no-es-correo',
      }).success,
    ).toBe(false);
  });
});
