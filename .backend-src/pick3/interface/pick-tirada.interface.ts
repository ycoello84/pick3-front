/* eslint-disable prettier/prettier */
export interface IPickTirada {
    _id: string;
    tstamp: any;
    dia: string;
    fecha: string;    
    fijo: string;
    suma: string;
    corrido: string;
    corrido1: string;
    corrido2: string;
    fireball: string;
    draw: string;
    id: string;
    createAt: string;
    updateAt: string;	
    rating: any[];
    comments: Comments[]
}

interface Comments {
    _id: string;
    count: number;
}